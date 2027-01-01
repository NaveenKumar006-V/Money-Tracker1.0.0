import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudUpload,
  DatabaseBackup,
  Download,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { useApp, validateBackupPayload } from '../context/AppContext';
import { CURRENCIES, type AppStateData, type CurrencyCode, type DateFormatStyle } from '../types/models';
import { formatDateTimeDisplay } from '../utils/date';
import { downloadJsonFile } from '../utils/export';
import {
  downloadDriveBackup,
  IS_GOOGLE_CONFIGURED,
  listDriveBackups,
  requestGoogleDriveAccess,
  revokeGoogleDriveAccess,
  uploadBackupToDrive,
} from '../utils/googleAuth';

export function SettingsView() {
  const {
    data,
    updateProfile,
    recordBackupLog,
    restoreFromBackup,
    resetDemoData,
    clearAllData,
    pushToast,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = useState(data?.profile.displayName ?? '');
  const [currency, setCurrency] = useState<CurrencyCode>(data?.profile.currency ?? 'INR');
  const [timezone, setTimezone] = useState(data?.profile.timezone ?? 'Asia/Kolkata');
  const [dateFormat, setDateFormat] = useState<DateFormatStyle>(data?.profile.dateFormat ?? 'DD MMM YYYY');
  const [dailyTime, setDailyTime] = useState(data?.profile.dailySummaryTime ?? '20:30');
  const [negMode, setNegMode] = useState<'warn' | 'block'>(data?.profile.negativeBalanceMode ?? 'warn');
  const [backupSchedule, setBackupSchedule] = useState<'manual' | 'daily' | 'weekly'>(data?.profile.backupSchedule ?? 'manual');

  const [driveBusy, setDriveBusy] = useState(false);
  const [driveFiles, setDriveFiles] = useState<Array<{ id: string; name: string; createdTime: string; size?: string }>>([]);
  const [pendingRestore, setPendingRestore] = useState<AppStateData | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!data) return;
    setDisplayName(data.profile.displayName);
    setCurrency(data.profile.currency);
    setTimezone(data.profile.timezone);
    setDateFormat(data.profile.dateFormat);
    setDailyTime(data.profile.dailySummaryTime);
    setNegMode(data.profile.negativeBalanceMode);
    setBackupSchedule(data.profile.backupSchedule);
  }, [data?.profile]);

  if (!data) return null;

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({
      displayName: displayName.trim() || data.profile.displayName,
      currency,
      timezone,
      dateFormat,
      dailySummaryTime: dailyTime,
      negativeBalanceMode: negMode,
      backupSchedule,
    });
  };

  const handleLocalBackup = () => {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `money-tracker-backup-${stamp}.json`;
    const sizeBytes = downloadJsonFile(data, fileName);
    recordBackupLog({
      provider: 'local_json',
      fileName,
      createdAt: new Date().toISOString(),
      sizeBytes,
      status: 'success',
      schemaVersion: data.schemaVersion,
    });
    pushToast('success', 'JSON backup downloaded successfully.');
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const checked = validateBackupPayload(parsed);
      if (!checked.valid) {
        pushToast('error', checked.error);
        return;
      }
      setPendingRestore(checked.data);
    } catch {
      pushToast('error', 'Restore rejected: invalid JSON file format.');
    }
  };

  const handleConnectDrive = async () => {
    setDriveBusy(true);
    try {
      await requestGoogleDriveAccess();
      updateProfile({ driveConnected: true, driveEmail: data.profile.email });
      const files = await listDriveBackups();
      setDriveFiles(files);
      pushToast('success', 'Google Drive appDataFolder connected.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Google Drive connection failed.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDisconnectDrive = () => {
    revokeGoogleDriveAccess();
    updateProfile({ driveConnected: false });
    setDriveFiles([]);
    pushToast('info', 'Google Drive permission revoked.');
  };

  const handleDriveBackup = async () => {
    setDriveBusy(true);
    try {
      const res = await uploadBackupToDrive(data);
      recordBackupLog({
        provider: 'google_drive',
        driveFileId: res.fileId,
        fileName: res.fileName,
        createdAt: new Date().toISOString(),
        sizeBytes: res.sizeBytes,
        status: 'success',
        schemaVersion: data.schemaVersion,
      });
      const files = await listDriveBackups();
      setDriveFiles(files);
      pushToast('success', 'Encrypted-in-transit backup saved to Google Drive appDataFolder.');
    } catch (err) {
      recordBackupLog({
        provider: 'google_drive',
        fileName: 'google-drive-backup.json',
        createdAt: new Date().toISOString(),
        sizeBytes: 0,
        status: 'failed',
        schemaVersion: data.schemaVersion,
        errorMessage: err instanceof Error ? err.message : 'Upload failed',
      });
      pushToast('error', err instanceof Error ? err.message : 'Drive backup failed.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDriveRestorePreview = async (fileId: string) => {
    setDriveBusy(true);
    try {
      const raw = await downloadDriveBackup(fileId);
      const checked = validateBackupPayload(raw);
      if (!checked.valid) {
        pushToast('error', checked.error);
        return;
      }
      setPendingRestore(checked.data);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to read Drive backup.');
    } finally {
      setDriveBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="grid-2">
        {/* Profile & Preferences (FR-004) */}
        <section className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Profile &amp; Preferences (FR-004)</h3>
              <p className="card-subtitle">Signed in as <strong>{data.profile.email}</strong> ({data.profile.authMode === 'google' ? 'Google OAuth' : 'Local Profile'})</p>
            </div>
          </div>
          <form onSubmit={handleSaveProfile} className="stack-md">
            <div className="form-grid">
              <div className="form-field full">
                <label className="form-label" htmlFor="st-name">Display Name</label>
                <input id="st-name" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="st-curr">Currency</label>
                <select id="st-curr" className="select" value={currency} onChange={(e) => setCurrency(e.target.value as CurrencyCode)}>
                  {Object.values(CURRENCIES).map((c) => (
                    <option key={c.code} value={c.code}>{c.code} ({c.symbol.trim()}) — {c.name}</option>
                  ))}
                </select>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="st-df">Date Format</label>
                <select id="st-df" className="select" value={dateFormat} onChange={(e) => setDateFormat(e.target.value as DateFormatStyle)}>
                  <option value="DD MMM YYYY">DD MMM YYYY (01 Jan 2027)</option>
                  <option value="DD/MM/YYYY">DD/MM/YYYY (01/01/2027)</option>
                  <option value="MM/DD/YYYY">MM/DD/YYYY (01/01/2027)</option>
                  <option value="YYYY-MM-DD">YYYY-MM-DD (2027-01-01)</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="st-tz">Timezone</label>
                <input id="st-tz" className="input" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="st-time">Daily Summary Time (FR-093)</label>
                <input id="st-time" type="time" className="input" value={dailyTime} onChange={(e) => setDailyTime(e.target.value)} />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="st-neg">Negative Balance Policy (FR-125)</label>
                <select id="st-neg" className="select" value={negMode} onChange={(e) => setNegMode(e.target.value as 'warn' | 'block')}>
                  <option value="warn">Warn &amp; require confirmation</option>
                  <option value="block">Block unless overdraft enabled</option>
                </select>
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor="st-bkp">Backup Schedule (FR-112)</label>
                <select id="st-bkp" className="select" value={backupSchedule} onChange={(e) => setBackupSchedule(e.target.value as 'manual' | 'daily' | 'weekly')}>
                  <option value="manual">Manual only</option>
                  <option value="daily">Daily reminder</option>
                  <option value="weekly">Weekly reminder</option>
                </select>
              </div>
            </div>
            <button type="submit" className="btn btn-primary">
              <Save size={15} /> Save Preferences
            </button>
          </form>
        </section>

        {/* Backup & Google Drive (FR-110–114) */}
        <section className="card stack-md">
          <div className="card-header" style={{ marginBottom: 4 }}>
            <div>
              <h3 className="card-title">Backup &amp; Google Drive Restore (FR-110–114)</h3>
              <p className="card-subtitle">
                Schema version <code>{data.schemaVersion}</code> • Separate OAuth permission from Sign-In
              </p>
            </div>
            <span className={`badge ${data.profile.driveConnected ? 'badge-green' : 'badge-slate'}`}>
              {data.profile.driveConnected ? 'Drive Connected' : 'Local JSON Active'}
            </span>
          </div>

          <div className="alert alert-info">
            <DatabaseBackup size={17} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              <strong>Offline JSON Backup:</strong> Download a complete, schema-versioned backup file anytime or restore from a
              previous snapshot with preview validation before overwriting data.
            </span>
          </div>

          <div className="row-wrap">
            <button type="button" className="btn btn-primary btn-sm" onClick={handleLocalBackup}>
              <Download size={15} /> Download JSON Backup
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}>
              <Upload size={15} /> Restore from JSON File
            </button>
            <input ref={fileInputRef} type="file" accept="application/json,.json" onChange={handleRestoreFileChange} style={{ display: 'none' }} />
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }} className="stack-sm">
            <div className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Cloud size={16} /> Google Drive Private App Folder (<code>appDataFolder</code>)
            </div>
            {!IS_GOOGLE_CONFIGURED ? (
              <div className="alert alert-warn">
                <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  To activate live Google Drive backups, set <code>VITE_GOOGLE_CLIENT_ID</code> in <code>.env</code> (or as a
                  GitHub Actions secret). Setup steps are included in <code>README.md</code>.
                </span>
              </div>
            ) : !data.profile.driveConnected ? (
              <button type="button" className="btn btn-gold btn-sm" disabled={driveBusy} onClick={handleConnectDrive}>
                <Cloud size={15} /> {driveBusy ? 'Connecting...' : 'Connect Google Drive (Explicit Consent)'}
              </button>
            ) : (
              <div className="stack-sm">
                <div className="row-wrap">
                  <button type="button" className="btn btn-gold btn-sm" disabled={driveBusy} onClick={handleDriveBackup}>
                    <CloudUpload size={15} /> Backup Now to Drive
                  </button>
                  <button type="button" className="btn btn-secondary btn-sm" disabled={driveBusy} onClick={handleDisconnectDrive}>
                    Disconnect Drive
                  </button>
                </div>
                {driveFiles.length > 0 && (
                  <div className="stack-sm">
                    {driveFiles.map((f) => (
                      <div key={f.id} className="item-row">
                        <div>
                          <div className="item-title">{f.name}</div>
                          <div className="form-hint">{formatDateTimeDisplay(f.createdTime, data.profile.dateFormat)}</div>
                        </div>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleDriveRestorePreview(f.id)}>
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {data.profile.lastBackupAt && (
            <div className="form-hint">
              Last successful backup: <strong>{formatDateTimeDisplay(data.profile.lastBackupAt, data.profile.dateFormat)}</strong>
            </div>
          )}
        </section>
      </div>

      {/* Backup Log & Audit Log */}
      <div className="grid-2">
        <section className="card">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Backup History</h3>
          {data.backupLogs.length === 0 ? (
            <p className="text-muted">No backups recorded yet.</p>
          ) : (
            <div className="stack-sm">
              {data.backupLogs.slice(0, 8).map((log) => (
                <div key={log.id} className="item-row">
                  <div>
                    <div className="item-title">{log.fileName}</div>
                    <div className="form-hint">
                      {log.provider === 'google_drive' ? 'Google Drive' : 'Local JSON'} • {(log.sizeBytes / 1024).toFixed(1)} KB •{' '}
                      {formatDateTimeDisplay(log.createdAt, data.profile.dateFormat)}
                    </div>
                  </div>
                  <span className={`badge ${log.status === 'success' ? 'badge-green' : 'badge-red'}`}>{log.status}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Recent Audit Activity</h3>
          <div className="stack-sm" style={{ maxHeight: 260, overflowY: 'auto' }}>
            {data.auditLogs.length === 0 ? (
              <p className="text-muted">No audit events recorded.</p>
            ) : (
              data.auditLogs.slice(0, 15).map((a) => (
                <div key={a.id} style={{ borderBottom: '1px solid var(--border)', paddingBottom: 8, fontSize: '0.82rem' }}>
                  <strong>{a.action}</strong> — {a.summary}
                  <div className="form-hint">{formatDateTimeDisplay(a.timestamp, data.profile.dateFormat)}</div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Data Management */}
      <section className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Data Management</h3>
            <p className="card-subtitle">Manage demo records or reset your local workspace</p>
          </div>
        </div>
        <div className="row-wrap">
          <button type="button" className="btn btn-secondary" onClick={resetDemoData}>
            <RefreshCw size={15} /> Reset to FRD Appendix A Demo Data
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setConfirmClear(true)}>
            <Trash2 size={15} /> Clear All Data &amp; Start Empty
          </button>
        </div>
      </section>

      {/* Restore Preview Modal (FR-113) */}
      <Modal
        open={Boolean(pendingRestore)}
        onClose={() => setPendingRestore(null)}
        title="Confirm Backup Restore"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPendingRestore(null)}>Cancel</button>
            <button type="button" className="btn btn-secondary" onClick={handleLocalBackup}>
              <Download size={14} /> Backup Current First
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (pendingRestore) restoreFromBackup(pendingRestore);
                setPendingRestore(null);
              }}
            >
              <RotateCcw size={14} /> Confirm Overwrite &amp; Restore
            </button>
          </>
        }
      >
        {pendingRestore && (
          <div className="stack-md">
            <div className="alert alert-warn">
              Restoring will overwrite your current local records. We recommend downloading a fresh backup of your current data first.
            </div>
            <div className="form-grid" style={{ fontSize: '0.88rem' }}>
              <div><strong>Schema Version:</strong> {pendingRestore.schemaVersion}</div>
              <div><strong>Currency:</strong> {pendingRestore.profile.currency}</div>
              <div><strong>Accounts:</strong> {pendingRestore.accounts.length}</div>
              <div><strong>Transactions:</strong> {pendingRestore.transactions.length}</div>
              <div><strong>People / Parties:</strong> {pendingRestore.people.length}</div>
              <div><strong>Obligations:</strong> {pendingRestore.obligations.length}</div>
            </div>
          </div>
        )}
      </Modal>

      {/* Clear All Data Confirmation */}
      <Modal
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        title="Clear All Personal Records?"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmClear(false)}>Cancel</button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                clearAllData();
                setConfirmClear(false);
              }}
            >
              Yes, Clear Everything
            </button>
          </>
        }
      >
        <div className="alert alert-danger">
          This permanently clears all local transactions, accounts, obligations, budgets, and reminders for this profile.
          Export a JSON backup first if you want to keep a copy.
        </div>
      </Modal>
    </div>
  );
}
