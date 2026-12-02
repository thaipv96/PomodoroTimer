import { useRef } from 'react';
import { X, Download, Upload, Trash2, RotateCcw, Github } from 'lucide-react';
import type { Settings } from '../types';
import { t } from '../i18n/translations';
import type { TranslationKey } from '../i18n/translations';

interface Props {
  settings: Settings;
  onChange: (settings: Settings) => void;
  onClose: () => void;
  onExport: () => void;
  onImport: (file: File) => void;
  onClear: () => void;
  onDefaults: () => void;
}
export default function SettingsPanel({ settings, onChange, onClose, onExport, onImport, onClear, onDefaults }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const label = (key: TranslationKey) => t(settings.language, key);
  const update = (patch: Partial<Settings>) => onChange({ ...settings, ...patch });
  const numberField = (key: 'focusDuration' | 'shortBreakDuration' | 'longBreakDuration' | 'longBreakInterval', title: string, min: number, max: number) => (
    <label className="setting-row">
      <span>{title}</span>
      <input type="number" min={min} max={max} value={settings[key]}
        onChange={(e) => update({ [key]: Math.min(max, Math.max(min, Number(e.target.value) || min)) })} />
    </label>
  );
  const toggle = (key: 'autoStartFocus' | 'autoStartBreak' | 'soundEnabled' | 'notificationEnabled', title: string) => (
    <label className="setting-row">
      <span>{title}</span>
      <input className="switch" type="checkbox" checked={settings[key]}
        onChange={(e) => update({ [key]: e.target.checked })} />
    </label>
  );
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="settings-panel" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="panel-header">
          <div><p className="eyebrow">POMODORO</p><h2 id="settings-title">{label('settings')}</h2></div>
          <button className="icon-button" onClick={onClose} aria-label="Close settings"><X size={20}/></button>
        </header>
        <div className="settings-content">
          <section className="settings-group">
            <h3>{label('timer')}</h3>
            {numberField('focusDuration', label('focusDuration'), 1, 180)}
            {numberField('shortBreakDuration', label('shortDuration'), 1, 60)}
            {numberField('longBreakDuration', label('longDuration'), 1, 120)}
            {numberField('longBreakInterval', label('interval'), 2, 12)}
          </section>
          <section className="settings-group">
            <h3>{label('behavior')}</h3>
            {toggle('autoStartFocus', label('autoStartFocus'))}
            {toggle('autoStartBreak', label('autoStartBreak'))}
          </section>
          <section className="settings-group">
            <h3>{label('appearance')}</h3>
            <label className="setting-row"><span>{label('theme')}</span>
              <select value={settings.theme} onChange={(e) => update({ theme: e.target.value as Settings['theme'] })}>
                <option value="light">{label('light')}</option><option value="dark">{label('dark')}</option><option value="system">{label('system')}</option>
              </select>
            </label>
            <label className="setting-row"><span>{label('language')}</span>
              <select value={settings.language} onChange={(e) => update({ language: e.target.value as Settings['language'] })}>
                <option value="vi">{label('vietnamese')}</option><option value="en">{label('english')}</option>
              </select>
            </label>
          </section>
          <section className="settings-group">
            <h3>{label('sound')}</h3>
            {toggle('soundEnabled', label('soundEnabled'))}
            {toggle('notificationEnabled', label('notifications'))}
          </section>
          <section className="settings-group">
            <h3>{label('data')}</h3>
            <div className="action-list">
              <button className="setting-action" onClick={onExport}><Download size={17}/>{label('export')}</button>
              <button className="setting-action" onClick={() => fileRef.current?.click()}><Upload size={17}/>{label('import')}</button>
              <button className="setting-action danger" onClick={onClear}><Trash2 size={17}/>{label('clearHistory')}</button>
              <button className="setting-action" onClick={onDefaults}><RotateCcw size={17}/>{label('resetSettings')}</button>
              <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => {
                const file = e.target.files?.[0]; if (file) onImport(file); e.currentTarget.value = '';
              }}/>
            </div>
          </section>
          <footer className="about-footer">
            <span>Pomodoro · v1.0.0</span>
            <a href="https://github.com/" target="_blank" rel="noreferrer"><Github size={15}/> GitHub</a>
          </footer>
        </div>
      </section>
    </div>
  );
}
