import { Plugin, ItemView, PluginSettingTab, Setting, TFile, Notice, getAllTags, debounce, normalizePath } from 'obsidian';
import { mountBrain } from './brain.js';
import CLAUDE_BRAIN from './claude-brain-data.js';

const BRAIN_FOLDER = "Claude's Brain";
// Changes whenever the bundled notes change, so an update knows there is something new to load.
const BRAIN_VERSION = String(CLAUDE_BRAIN.length) + ':' + JSON.stringify(CLAUDE_BRAIN).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

const VIEW = 'second-brain-3d-view';
const DEFAULTS = { groupBy: 'folder', ignore: '', view: {}, brainVersion: '' };

class BrainView extends ItemView {
  constructor(leaf, plugin) { super(leaf); this.plugin = plugin; this.brain = null; this.sig = '' }
  getViewType() { return VIEW }
  getDisplayText() { return 'Second Brain' }
  getIcon() { return 'brain-circuit' }
  async onOpen() {
    this.contentEl.empty(); this.contentEl.addClass('sb-host');
    this.render();
    const later = debounce(() => this.render(), 1500, true);
    this.registerEvent(this.app.metadataCache.on('resolved', later));
    this.registerEvent(this.app.vault.on('rename', later));
    this.registerEvent(this.app.vault.on('delete', later));
  }
  render(force) {
    const g = this.plugin.buildGraph();
    const sig = g.notes.length + ':' + g.links.length + ':' + g.notes.map(n => n.path + n.group).join('|').length;
    if (!force && this.brain && sig === this.sig) return;
    this.sig = sig;
    const camera = this.brain && this.brain.getCamera();
    if (this.brain) this.brain.destroy();
    try {
      this.brain = mountBrain(this.contentEl, g, {
        camera,
        prefs: this.plugin.settings.view,
        savePrefs: p => { this.plugin.settings.view = p; this.plugin.saveSettings() },
        openNote: path => {
          const f = this.app.vault.getAbstractFileByPath(path);
          if (f instanceof TFile) this.app.workspace.getLeaf('tab').openFile(f);
        }
      });
      if (!g.notes.length) {
        const box = this.contentEl.querySelector('.sb-empty > div');
        if (box) {
          const b = box.createEl('button', { cls: 'sb-install', text: "Load Claude's brain" });
          b.onclick = () => this.plugin.installClaudeBrain();
        }
      }
    } catch (e) {
      console.error('Second Brain 3D', e);
      this.brain = null;
      this.contentEl.createEl('p', { text: 'Second Brain could not start the 3D view on this device (WebGL is needed).' });
    }
  }
  async onClose() { if (this.brain) this.brain.destroy(); this.brain = null }
}

export default class SecondBrainPlugin extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    this.registerView(VIEW, leaf => new BrainView(leaf, this));
    this.addRibbonIcon('brain-circuit', 'Open Second Brain', () => this.activate());
    this.addCommand({ id: 'open', name: 'Open Second Brain', callback: () => this.activate() });
    this.addCommand({ id: 'install-claude-brain', name: "Install or update Claude's brain", callback: () => this.installClaudeBrain() });
    this.addSettingTab(new BrainSettings(this.app, this));
    // Once Claude's brain is installed, load new notes from each plugin update without a tap.
    this.app.workspace.onLayoutReady(() => setTimeout(() => this.autoUpdateBrain(), 3000));
  }
  async autoUpdateBrain() {
    const installed = this.settings.brainVersion || this.app.vault.getAbstractFileByPath(BRAIN_FOLDER);
    if (installed && this.settings.brainVersion !== BRAIN_VERSION) await this.installClaudeBrain(true);
  }
  async saveSettings() { await this.saveData(this.settings) }
  // Writes the bundled notes into "Claude's Brain/<Area>/<Title>.md". Re-running updates them;
  // files in that folder are overwritten, so personal notes belong elsewhere in the vault.
  async installClaudeBrain(auto) {
    const vault = this.app.vault;
    const ensureFolder = async p => { if (!vault.getAbstractFileByPath(p)) await vault.createFolder(p).catch(() => {}) };
    await ensureFolder(BRAIN_FOLDER);
    let made = 0, updated = 0;
    for (const n of CLAUDE_BRAIN) {
      const dir = normalizePath(`${BRAIN_FOLDER}/${n.area}`);
      await ensureFolder(dir);
      const path = normalizePath(`${dir}/${n.title}.md`);
      const text = `---\ncreated: ${n.created}\nsource: Claude\n---\n\n${n.body}\n`;
      const f = vault.getAbstractFileByPath(path);
      if (f instanceof TFile) { if (await vault.read(f) !== text) { await vault.modify(f, text); updated++ } }
      else { await vault.create(path, text); made++ }
    }
    this.settings.brainVersion = BRAIN_VERSION; await this.saveSettings();
    if (!auto || made || updated) new Notice(`Claude's brain: ${made} notes added, ${updated} updated.`);
    setTimeout(() => this.refreshAll(), 1500);
  }
  async activate() {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(VIEW)[0];
    if (!leaf) { leaf = ws.getLeaf('tab'); await leaf.setViewState({ type: VIEW, active: true }) }
    ws.revealLeaf(leaf);
  }
  refreshAll() { this.app.workspace.getLeavesOfType(VIEW).forEach(l => l.view instanceof BrainView && l.view.render(true)) }
  buildGraph() {
    const ignore = this.settings.ignore.split(',').map(s => s.trim().replace(/^\/|\/$/g, '')).filter(Boolean);
    const mc = this.app.metadataCache;
    const files = this.app.vault.getMarkdownFiles()
      .filter(f => !ignore.some(p => f.path === p || f.path.startsWith(p + '/')))
      .sort((a, b) => a.path.localeCompare(b.path));
    const idx = new Map(files.map((f, i) => [f.path, i]));
    const groupOf = (f, cache) => {
      if (this.settings.groupBy === 'tag') {
        const tags = (cache && getAllTags(cache)) || [];
        return tags.length ? tags[0].replace(/^#/, '').split('/')[0] : 'Untagged';
      }
      const parts = f.path.split('/');
      // Claude's notes are coloured by their area subfolder, not all as one "Claude's Brain" area.
      if (parts[0] === BRAIN_FOLDER && parts.length > 2) return parts[1];
      return parts.length > 1 ? parts[0] : 'Vault root';
    };
    const notes = files.map(f => {
      const cache = mc.getFileCache(f), fm = cache && cache.frontmatter;
      let ts = Date.parse(fm && (fm.created || fm.date || fm.Created) || '');
      if (!isFinite(ts)) ts = f.stat.ctime;
      return { title: f.basename, path: f.path, group: groupOf(f, cache), ts };
    });
    const links = [], rl = mc.resolvedLinks || {};
    for (const s in rl) {
      const a = idx.get(s); if (a == null) continue;
      for (const d in rl[s]) { const b = idx.get(d); if (b != null && b !== a) links.push([a, b]) }
    }
    return { notes, links };
  }
}

class BrainSettings extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin }
  display() {
    const { containerEl: el } = this; el.empty();
    new Setting(el).setName('Group notes by')
      .setDesc('What counts as an "area of your life". Up to 6 areas get their own colour; the rest are grouped as Other.')
      .addDropdown(d => d.addOption('folder', 'Top-level folder').addOption('tag', 'First tag')
        .setValue(this.plugin.settings.groupBy)
        .onChange(async v => { this.plugin.settings.groupBy = v; await this.plugin.saveSettings(); this.plugin.refreshAll() }));
    new Setting(el).setName('Ignore folders')
      .setDesc('Comma-separated folder paths to leave out, for example Templates, Attachments.')
      .addText(t => t.setPlaceholder('Templates, Archive').setValue(this.plugin.settings.ignore)
        .onChange(async v => { this.plugin.settings.ignore = v; await this.plugin.saveSettings(); this.plugin.refreshAll() }));
    new Setting(el).setName("Claude's brain")
      .setDesc(`Add or update ${CLAUDE_BRAIN.length} linked notes of what Claude knows, in a folder called "${BRAIN_FOLDER}". Once installed, new notes load by themselves when the plugin updates. Files in that folder are overwritten on update. To stop, delete the folder.`)
      .addButton(b => b.setButtonText('Install or update').setCta().onClick(() => this.plugin.installClaudeBrain()));
  }
}
