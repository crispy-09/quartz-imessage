import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { AccountState, ActivationData } from '../types';

interface OnboardingModalProps {
  account: AccountState;
  startAtActivation: boolean;
  onClose: () => void;
  onImportActivation: (data: ActivationData) => Promise<void>;
  onBeginLogin: (appleId: string, password: string) => Promise<void>;
  onSubmit2FA: (code: string) => Promise<void>;
  onSync: () => Promise<void>;
}

const SAMPLE_ACTIVATION: ActivationData = {
  serial_number: 'C02YW123LVCG',
  board_id: 'Mac-937A206F2EE63C01',
  mlb: 'C0291234567J1GN1H',
  rom: 'A1B2C3D4E5F6',
  model: 'MacBookPro15,1',
  os_version: '14.7',
  imported_at: new Date().toISOString(),
};

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  account,
  startAtActivation,
  onClose,
  onImportActivation,
  onBeginLogin,
  onSubmit2FA,
  onSync,
}) => {
  const stepAfterActivation = account.logged_in ? 3 : 2;
  const [step, setStep] = useState<1 | 2 | 3>(
    account.activation && !startAtActivation ? stepAfterActivation : 1,
  );
  const [rawJson, setRawJson] = useState('');
  const [serial, setSerial] = useState(account.activation?.serial_number ?? '');
  const [boardId, setBoardId] = useState(account.activation?.board_id ?? '');
  const [mlb, setMlb] = useState(account.activation?.mlb ?? '');
  const [rom, setRom] = useState(account.activation?.rom ?? '');
  const [model, setModel] = useState(account.activation?.model ?? '');
  const [osVersion, setOsVersion] = useState(account.activation?.os_version ?? '14.7');

  const [appleId, setAppleId] = useState(account.apple_id ?? '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLoadJson = (text: string) => {
    setRawJson(text);
    setError(null);
    if (!text.trim()) return;
    try {
      const parsed = JSON.parse(text) as Partial<ActivationData>;
      if (parsed.serial_number) setSerial(parsed.serial_number);
      if (parsed.board_id) setBoardId(parsed.board_id);
      if (parsed.mlb) setMlb(parsed.mlb);
      if (parsed.rom) setRom(parsed.rom);
      if (parsed.model) setModel(parsed.model);
      if (parsed.os_version) setOsVersion(parsed.os_version);
    } catch {
      // let user finish typing/pasting
    }
  };

  const handleSaveActivation = async () => {
    setBusy(true);
    setError(null);
    try {
      await onImportActivation({
        serial_number: serial.trim(),
        board_id: boardId.trim(),
        mlb: mlb.trim(),
        rom: rom.trim(),
        model: model.trim(),
        os_version: osVersion.trim() || '14.7',
        imported_at: new Date().toISOString(),
      });
      setStep(stepAfterActivation);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async () => {
    setBusy(true);
    setError(null);
    try {
      await onBeginLogin(appleId.trim(), password);
      setPassword('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handle2FA = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit2FA(code.trim());
      setStep(3);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleFinishSync = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSync();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {step === 1
                ? 'One-Time Intel Mac Activation'
                : step === 2
                  ? 'Sign in with Apple Account'
                  : 'Sync & Handle Setup'}
            </h2>
            <p className="modal-subtitle">
              {step === 1
                ? 'Run scripts/extract-mac-info.sh once on the Intel Mac, paste the JSON here, then turn the Mac off.'
                : step === 2
                  ? 'Authenticate directly with Apple GSA using your Apple Account and 6-digit 2FA code.'
                  : 'Important notes on Messages in iCloud (ADP) and phone number registration.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="step-indicator">
          <div className={`step-dot ${step >= 1 ? 'active' : ''}`} />
          <div className={`step-dot ${step >= 2 ? 'active' : ''}`} />
          <div className={`step-dot ${step >= 3 ? 'active' : ''}`} />
        </div>

        {error && (
          <div className="info-box red">
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{error}</span>
          </div>
        )}

        {step === 1 && (
          <>
            <div className="info-box blue">
              <Info size={16} style={{ flexShrink: 0, marginTop: 1, color: 'var(--accent-blue)' }} />
              <span>
                The Intel Mac does <strong>not</strong> need to stay on 24/7. Run{' '}
                <code className="code-inline">bash scripts/extract-mac-info.sh</code> once and paste
                the output below.
              </span>
            </div>

            <div className="field">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="mac-json">Paste activation JSON (optional)</label>
                <button
                  type="button"
                  style={{
                    border: 'none',
                    background: 'none',
                    color: 'var(--accent-blue)',
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                  onClick={() => handleLoadJson(JSON.stringify(SAMPLE_ACTIVATION, null, 2))}
                >
                  Fill sample data
                </button>
              </div>
              <textarea
                id="mac-json"
                rows={3}
                placeholder='{"serial_number": "C02...", "board_id": "Mac-...", ...}'
                value={rawJson}
                onChange={(e) => handleLoadJson(e.target.value)}
              />
            </div>

            <div className="field-grid">
              <div className="field">
                <label htmlFor="mac-serial">Serial Number</label>
                <input
                  id="mac-serial"
                  value={serial}
                  onChange={(e) => setSerial(e.target.value)}
                  placeholder="C02YW123LVCG"
                />
              </div>
              <div className="field">
                <label htmlFor="mac-board">Board ID</label>
                <input
                  id="mac-board"
                  value={boardId}
                  onChange={(e) => setBoardId(e.target.value)}
                  placeholder="Mac-937A206F2EE63C01"
                />
              </div>
              <div className="field">
                <label htmlFor="mac-mlb">MLB</label>
                <input
                  id="mac-mlb"
                  value={mlb}
                  onChange={(e) => setMlb(e.target.value)}
                  placeholder="C0291234567J1GN1H"
                />
              </div>
              <div className="field">
                <label htmlFor="mac-rom">ROM</label>
                <input
                  id="mac-rom"
                  value={rom}
                  onChange={(e) => setRom(e.target.value)}
                  placeholder="A1B2C3D4E5F6"
                />
              </div>
              <div className="field">
                <label htmlFor="mac-model">Model Identifier</label>
                <input
                  id="mac-model"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="MacBookPro15,1"
                />
              </div>
              <div className="field">
                <label htmlFor="mac-os">macOS Version</label>
                <input
                  id="mac-os"
                  value={osVersion}
                  onChange={(e) => setOsVersion(e.target.value)}
                  placeholder="14.7"
                />
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setStep(stepAfterActivation)}>
                Skip for now
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={handleSaveActivation}
              >
                Save &amp; Continue
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            {account.backend_mode === 'mock' && (
              <div className="info-box amber">
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1, color: 'var(--accent-amber)' }} />
                <span>
                  Running in <strong>Demo / Mock mode</strong>. Any email, password, and 6-digit code
                  (e.g. <code className="code-inline">123456</code>) work locally without sending
                  credentials over the network.
                </span>
              </div>
            )}

            {!account.awaiting_2fa ? (
              <>
                <div className="field">
                  <label htmlFor="apple-id">Apple Account Email</label>
                  <input
                    id="apple-id"
                    type="email"
                    placeholder="you@icloud.com"
                    value={appleId}
                    onChange={(e) => setAppleId(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="apple-password">Password</label>
                  <input
                    id="apple-password"
                    type="password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || !appleId.trim() || !password}
                    onClick={handleLogin}
                  >
                    Sign In
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="info-box blue">
                  <Info size={16} style={{ flexShrink: 0, marginTop: 1, color: 'var(--accent-blue)' }} />
                  <span>
                    Enter the 6-digit verification code sent to your trusted Apple device for{' '}
                    <strong>{account.apple_id}</strong>.
                  </span>
                </div>
                <div className="field">
                  <label htmlFor="tfa-code">Verification Code</label>
                  <input
                    id="tfa-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="123456"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    style={{ letterSpacing: '0.28em', fontSize: 18, textAlign: 'center' }}
                  />
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
                    Back
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || code.length !== 6}
                    onClick={handle2FA}
                  >
                    Verify &amp; Continue
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {step === 3 && (
          <>
            <div className="info-box blue">
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1, color: 'var(--accent-blue)' }} />
              <span>
                Signed in as <strong>{account.apple_id}</strong>. Your Apple Account email is ready
                for direct iMessage delivery.
              </span>
            </div>

            <div className="info-box amber">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1, color: 'var(--accent-amber)' }} />
              <div>
                <strong>Messages in iCloud (ADP check)</strong>
                <div style={{ marginTop: 4 }}>
                  If you aren't sure whether <em>Advanced Data Protection</em> is enabled, check{' '}
                  <strong>Settings → [Your Name] → iCloud → Advanced Data Protection</strong> on
                  an Apple device. History sync requires ADP to be <strong>Off</strong>.
                </div>
              </div>
            </div>

            <div className="info-box blue">
              <Info size={16} style={{ flexShrink: 0, marginTop: 1, color: 'var(--accent-blue)' }} />
              <div>
                <strong>Phone number registration</strong>
                <div style={{ marginTop: 4 }}>
                  One-time Mac activation registers your Apple Account email(s). Using your phone
                  number without an iPhone requires a separate Phone Number Registration (PNR) flow,
                  which is tracked in Settings → Active Handles.
                </div>
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={handleFinishSync}
              >
                Sync Messages &amp; Open Inbox
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
