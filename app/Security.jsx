import { useState, useEffect } from "react";

function Code({ auth, factor, done }) {
  const [error, say] = useState("");
  const [busy, wait] = useState(false);
  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const code = new FormData(event.currentTarget).get("code");
        wait(true);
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

export function Security({ auth }) {
  const [factor, set] = useState(null);
  const [msg, say] = useState("");
  const [busy, wait] = useState(false);
  async function start() {
    wait(true);
    try {
      const { data, error } = await auth.mfa.listFactors();
      if (error) throw error;
      if (data.totp.length) return say("Authenticator already enabled.");
      const result = await auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "Control Money " + Date.now(),
      });
      if (result.error) throw result.error;
      set(result.data);
    } catch {
      say("Cannot start setup. Check Supabase TOTP settings and retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>Account security · Authenticator app</summary>
      <p>
        Keep a secure backup of your authenticator. Losing it can lock you out.
        Database protection requires the Supabase MFA policy.
      </p>
      {factor ? (
        <>
          <p>Scan this private QR code in your authenticator app.</p>
          <img
            width="200"
            src={factor.totp.qr_code}
            alt="Authenticator setup QR code"
          />
          <Code
            auth={auth}
            factor={factor}
            done={() => {
              set(null);
              say("Two-step sign-in enabled.");
            }}
          />
          <button
            onClick={async () => {
              await auth.mfa.unenroll({ factorId: factor.id });
              set(null);
            }}
          >
            Cancel setup
          </button>
        </>
      ) : (
        <button disabled={busy} onClick={start}>
          Set up authenticator
        </button>
      )}
      <p role="status">{msg}</p>
    </details>
  );
}
