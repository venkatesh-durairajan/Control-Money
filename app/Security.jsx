import { useState, useEffect, useRef } from "react";

function Code({ auth, factor, done, onBusy }) {
  const [error, say] = useState("");
  const [busy, wait] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const code = new FormData(event.currentTarget).get("code");
        wait(true);
        onBusy?.(true);
        try {
          const { error } = await auth.mfa.challengeAndVerify({
            factorId: factor.id,
            code,
          });
          if (error) throw error;
          done();
        } catch {
          say("Verification failed. Check your code and try again.");
        } finally {
          wait(false);
          onBusy?.(false);
        }
      }}
    >
      <label>
        Authenticator code
        <input
          required
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
        />
      </label>
      <button disabled={busy} className="primary">
        Verify code
      </button>
      <small role="status">{error}</small>
    </form>
  );
}

export function Gate({ auth, children }) {
  const [gate, set] = useState(null);
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const { data, error } = await auth.mfa.listFactors();
        if (error) throw error;
        let challenge = null;
        if (data.totp.length) {
          const level = await auth.mfa.getAuthenticatorAssuranceLevel();
          if (level.error) throw level.error;
          if (level.data.currentLevel !== "aal2") challenge = data.totp[0];
        }
        if (active) set({ challenge });
      } catch {
        if (active) set({ error: true });
      }
    }
    check();
    return () => {
      active = false;
    };
  }, [auth]);
  if (gate && !gate.error && !gate.challenge) return children;
  return (
    <main className="welcome">
      <section>
        <h1>
          {gate?.challenge
            ? "Two-step sign-in"
            : gate?.error
              ? "Could not verify account"
              : "Checking account…"}
        </h1>
        {gate?.challenge && (
          <Code auth={auth} factor={gate.challenge} done={() => set({})} />
        )}
        {gate?.error && (
          <button onClick={() => location.reload()}>Retry</button>
        )}
        <button onClick={() => auth.signOut({ scope: "local" })}>
          Sign out
        </button>
      </section>
    </main>
  );
}

export function Security({ db }) {
  const dialog = useRef(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(null);
  const mfa = db.auth.mfa;

  async function inspect() {
    dialog.current.showModal();
    setStatus("Checking account…");
    try {
      const { data, error } = await mfa.listFactors();
      if (error) throw error;
      const policy = await db.rpc("cm_mfa_ready");
      if (policy.error || policy.data !== true) {
        setStatus("Could not confirm database protection. Run the latest mfa.sql in the Supabase SQL Editor, then reopen Private account.");
        return;
      }
      setStatus(data.totp.length ? "Two-factor authentication is on." : "ready");
    } catch {
      setStatus("Could not check your account. Close and retry.");
    }
  }

  async function enroll() {
    setStatus("Preparing authenticator…");
    try {
      const { data, error } = await mfa.enroll({
        factorType: "totp", issuer: "Control Money",
        friendlyName: "Control Money " + Date.now(),
      });
      if (error) throw error;
      setPending(data);
      setStatus("");
    } catch {
      setStatus("Setup failed. Check that authenticator apps are enabled in Supabase and retry.");
    }
  }

  const [verifying, setVerifying] = useState(false);
  const busy = verifying || status.endsWith("…");
  return (
    <>
      <button className="accountLink" onClick={inspect}>Private account · AUD</button>
      <dialog ref={dialog} className="securityDialog" aria-labelledby="securityTitle"
        onCancel={event => { if (busy || pending) event.preventDefault(); }}>
        <h2 id="securityTitle">Two-factor authentication</h2>
        {status === "ready" ? (
          <>
            <p>Use an authenticator app to add a six-digit code to each new sign-in. Keep a secure backup of your authenticator before changing phones.</p>
            <button className="primary" onClick={enroll}>Set up authenticator</button>
          </>
        ) : <p role="status">{status}</p>}
        {pending && (
          <>
            <p>Scan this private QR code with your authenticator app. Enter the six-digit code below to enable two-factor authentication.</p>
            <img width="210" height="210" alt="Authenticator setup QR code"
              src={pending.totp.qr_code} />
            <Code auth={db.auth} factor={pending} onBusy={setVerifying} done={() => {
              setPending(null);
              setStatus("Two-factor authentication is on.");
            }} />
          </>
        )}
        <button disabled={busy} onClick={async () => {
          if (pending) {
            setStatus("Cancelling…");
            const { error } = await mfa.unenroll({ factorId: pending.id }).catch(() => ({ error: true }));
            if (error) { location.reload(); return; }
            setPending(null);
          }
          dialog.current.close();
        }}>{pending ? "Cancel setup" : "Close"}</button>
      </dialog>
    </>
  );
}
