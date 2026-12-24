/* joBEE Fill — profile storage + optional passphrase encryption.
   Plain mode (default): profile object in chrome.storage.local, as v1.
   Protected mode: profile stored ONLY as AES-GCM ciphertext; the key is
   derived from the user's passphrase with PBKDF2 and kept only in
   chrome.storage.session (wiped when the browser closes).
   No network anywhere. Nothing here ever sends data out. */
(function (global) {
  'use strict';

  var PROFILE_KEY = 'jobeeFillProfile';
  var VAULT_KEY = 'jobeeFillVault';
  var SESSION_KEY = 'jobeeFillSessionKey';
  var FAIL_KEY = 'jobeeFillUnlockFails';
  var ITERATIONS = 310000; /* PBKDF2-HMAC-SHA256, above OWASP 210k floor */
  var AUTO_LOCK_MS = 30 * 60 * 1000;

  /* ---------------- storage adapters ---------------- */
  function chromeArea(area) {
    return {
      get: function (key) { return area.get(key); },
      set: function (obj) { return area.set(obj); },
      remove: function (key) { return area.remove(key); }
    };
  }
  function webArea(store) {
    return {
      get: function (key) {
        var out = {};
        try {
          var raw = store.getItem(key);
          if (raw !== null) out[key] = JSON.parse(raw);
        } catch (e) { /* unreadable storage reads as empty */ }
        return Promise.resolve(out);
      },
      set: function (obj) {
        Object.keys(obj).forEach(function (key) {
          store.setItem(key, JSON.stringify(obj[key]));
        });
        return Promise.resolve();
      },
      remove: function (key) { store.removeItem(key); return Promise.resolve(); }
    };
  }
  function defaultAdapters() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return {
        local: chromeArea(chrome.storage.local),
        session: chrome.storage.session
          ? chromeArea(chrome.storage.session)
          : webArea(global.sessionStorage)
      };
    }
    return { local: webArea(global.localStorage), session: webArea(global.sessionStorage) };
  }
  var adapters = null;
  function store() {
    if (!adapters) adapters = defaultAdapters();
    return adapters;
  }
  function configure(custom) { adapters = custom; } /* tests inject memory stores */

  /* ---------------- encoding helpers ---------------- */
  function bytesToB64(bytes) {
    var bin = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    var bin = atob(String(b64 || ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function subtle() {
    var c = global.crypto;
    if (!c || !c.subtle) throw new Error('WebCrypto is not available in this browser.');
    return c.subtle;
  }
  function randomBytes(n) {
    var bytes = new Uint8Array(n);
    global.crypto.getRandomValues(bytes);
    return bytes;
  }

  /* ---------------- crypto core ---------------- */
  function deriveKey(passphrase, saltBytes, iterations) {
    var enc = new TextEncoder();
    return subtle().importKey('raw', enc.encode(String(passphrase)), 'PBKDF2', false, ['deriveKey'])
      .then(function (baseKey) {
        return subtle().deriveKey(
          { name: 'PBKDF2', salt: saltBytes, iterations: iterations, hash: 'SHA-256' },
          baseKey,
          { name: 'AES-GCM', length: 256 },
          true, /* extractable: raw key lives only in session storage */
          ['encrypt', 'decrypt']);
      });
  }
  function encryptWithKey(key, profile, saltBytes, iterations) {
    var iv = randomBytes(12);
    var plain = new TextEncoder().encode(JSON.stringify(profile));
    return subtle().encrypt({ name: 'AES-GCM', iv: iv }, key, plain).then(function (cipher) {
      return {
        v: 1,
        kdf: 'PBKDF2-SHA256',
        iterations: iterations,
        salt: bytesToB64(saltBytes),
        iv: bytesToB64(iv),
        data: bytesToB64(new Uint8Array(cipher))
      };
    });
  }
  function decryptWithKey(key, blob) {
    return subtle().decrypt(
      { name: 'AES-GCM', iv: b64ToBytes(blob.iv) }, key, b64ToBytes(blob.data)
    ).then(function (plain) {
      return JSON.parse(new TextDecoder().decode(plain));
    });
  }
  function isVaultBlob(blob) {
    return !!(blob && typeof blob === 'object' && blob.v === 1 &&
      typeof blob.salt === 'string' && typeof blob.iv === 'string' &&
      typeof blob.data === 'string' && Number(blob.iterations) >= 100000);
  }
  /* Pure helpers, also used for encrypted backup files. */
  function encryptProfile(profile, passphrase, iterations) {
    var salt = randomBytes(16);
    var rounds = iterations || ITERATIONS;
    return deriveKey(passphrase, salt, rounds).then(function (key) {
      return encryptWithKey(key, profile, salt, rounds);
    });
  }
  function decryptProfile(blob, passphrase) {
    if (!isVaultBlob(blob)) return Promise.reject(new Error('Not an encrypted joBEE Fill backup.'));
    return deriveKey(passphrase, b64ToBytes(blob.salt), Number(blob.iterations))
      .then(function (key) { return decryptWithKey(key, blob); });
  }

  /* ---------------- session key ---------------- */
  function readSession() {
    return store().session.get(SESSION_KEY).then(function (data) {
      return data[SESSION_KEY] || null;
    });
  }
  function writeSession(key, now) {
    return subtle().exportKey('raw', key).then(function (raw) {
      var obj = {};
      obj[SESSION_KEY] = {
        key: bytesToB64(new Uint8Array(raw)),
        unlockedAt: now,
        lastActiveAt: now
      };
      return store().session.set(obj);
    });
  }
  function clearSession() { return store().session.remove(SESSION_KEY); }
  function sessionKeyIfFresh(now) {
    return readSession().then(function (session) {
      if (!session || !session.key) return null;
      if (now - Number(session.lastActiveAt || 0) > AUTO_LOCK_MS) {
        return clearSession().then(function () { return null; }); /* auto-lock */
      }
      return subtle().importKey('raw', b64ToBytes(session.key),
        { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    });
  }
  function touchSession(now) {
    return readSession().then(function (session) {
      if (!session) return null;
      session.lastActiveAt = now;
      var obj = {};
      obj[SESSION_KEY] = session;
      return store().session.set(obj);
    });
  }

  function lockedError() {
    var error = new Error('Profile is locked. Unlock with your passphrase first.');
    error.code = 'LOCKED';
    return error;
  }
  function wrongPassError() {
    var error = new Error('Wrong passphrase.');
    error.code = 'WRONG_PASSPHRASE';
    return error;
  }
  function clean(profile) {
    return global.JobeeSchema ? global.JobeeSchema.cleanProfile(profile) : (profile || {});
  }
  function readLocal() {
    return store().local.get(VAULT_KEY).then(function (vaultData) {
      return store().local.get(PROFILE_KEY).then(function (profileData) {
        return { vault: vaultData[VAULT_KEY] || null, profile: profileData[PROFILE_KEY] || null };
      });
    });
  }

  /* ---------------- public API ---------------- */
  function status(now) {
    now = now || Date.now();
    return readLocal().then(function (local) {
      var isProtected = isVaultBlob(local.vault);
      if (!isProtected) {
        return { protected: false, locked: false, hasProfile: !!local.profile };
      }
      return sessionKeyIfFresh(now).then(function (key) {
        return { protected: true, locked: !key, hasProfile: true };
      });
    });
  }

  function loadProfile(now) {
    now = now || Date.now();
    return readLocal().then(function (local) {
      if (!isVaultBlob(local.vault)) return clean(local.profile);
      return sessionKeyIfFresh(now).then(function (key) {
        if (!key) throw lockedError();
        return decryptWithKey(key, local.vault).then(function (profile) {
          return touchSession(now).then(function () { return clean(profile); });
        }).catch(function () {
          return clearSession().then(function () { throw lockedError(); });
        });
      });
    });
  }

  function saveProfile(profile, now) {
    now = now || Date.now();
    var cleaned = clean(profile);
    return readLocal().then(function (local) {
      if (!isVaultBlob(local.vault)) {
        var obj = {};
        obj[PROFILE_KEY] = cleaned;
        return store().local.set(obj);
      }
      return sessionKeyIfFresh(now).then(function (key) {
        if (!key) throw lockedError();
        return encryptWithKey(key, cleaned, b64ToBytes(local.vault.salt),
          Number(local.vault.iterations)).then(function (blob) {
          var vaultObj = {};
          vaultObj[VAULT_KEY] = blob;
          return store().local.set(vaultObj).then(function () { return touchSession(now); });
        });
      });
    });
  }

  function enableLock(passphrase, now) {
    now = now || Date.now();
    if (!passphrase || String(passphrase).length < 6) {
      var error = new Error('Passphrase must be at least 6 characters.');
      error.code = 'SHORT_PASSPHRASE';
      return Promise.reject(error);
    }
    return readLocal().then(function (local) {
      if (isVaultBlob(local.vault)) throw new Error('Passphrase lock is already on.');
      var profile = clean(local.profile);
      var salt = randomBytes(16);
      return deriveKey(passphrase, salt, ITERATIONS).then(function (key) {
        return encryptWithKey(key, profile, salt, ITERATIONS).then(function (blob) {
          var obj = {};
          obj[VAULT_KEY] = blob;
          return store().local.set(obj)
            .then(function () { return store().local.remove(PROFILE_KEY); })
            .then(function () { return writeSession(key, now); })
            .then(function () { return profile; });
        });
      });
    });
  }

  function unlock(passphrase, now, opts) {
    now = now || Date.now();
    opts = opts || {};
    return readLocal().then(function (local) {
      if (!isVaultBlob(local.vault)) return clean(local.profile);
      return deriveKey(passphrase, b64ToBytes(local.vault.salt), Number(local.vault.iterations))
        .then(function (key) {
          return decryptWithKey(key, local.vault).then(function (profile) {
            var clearFails = {};
            clearFails[FAIL_KEY] = { count: 0, lastAt: 0 };
            return store().session.set(clearFails)
              .then(function () { return writeSession(key, now); })
              .then(function () { return clean(profile); });
          }).catch(function () {
            /* small growing delay so guessing stays slow */
            return store().session.get(FAIL_KEY).then(function (data) {
              var fails = data[FAIL_KEY] || { count: 0, lastAt: 0 };
              fails.count = Number(fails.count || 0) + 1;
              fails.lastAt = now;
              var obj = {};
              obj[FAIL_KEY] = fails;
              return store().session.set(obj).then(function () {
                var delay = opts.noDelay ? 0 : Math.min(400 * fails.count, 5000);
                return new Promise(function (resolve) { setTimeout(resolve, delay); });
              }).then(function () { throw wrongPassError(); });
            });
          });
        });
    });
  }

  function lock() { return clearSession(); }

  function disableLock(passphrase) {
    return readLocal().then(function (local) {
      if (!isVaultBlob(local.vault)) return clean(local.profile);
      return decryptProfile(local.vault, passphrase).catch(function () {
        throw wrongPassError();
      }).then(function (profile) {
        var cleaned = clean(profile);
        var obj = {};
        obj[PROFILE_KEY] = cleaned;
        return store().local.set(obj)
          .then(function () { return store().local.remove(VAULT_KEY); })
          .then(clearSession)
          .then(function () { return cleaned; });
      });
    });
  }

  function changePassphrase(oldPassphrase, newPassphrase, now) {
    now = now || Date.now();
    if (!newPassphrase || String(newPassphrase).length < 6) {
      var error = new Error('Passphrase must be at least 6 characters.');
      error.code = 'SHORT_PASSPHRASE';
      return Promise.reject(error);
    }
    return readLocal().then(function (local) {
      if (!isVaultBlob(local.vault)) throw new Error('Passphrase lock is not on.');
      return decryptProfile(local.vault, oldPassphrase).catch(function () {
        throw wrongPassError();
      }).then(function (profile) {
        var cleaned = clean(profile);
        var salt = randomBytes(16);
        return deriveKey(newPassphrase, salt, ITERATIONS).then(function (key) {
          return encryptWithKey(key, cleaned, salt, ITERATIONS).then(function (blob) {
            var obj = {};
            obj[VAULT_KEY] = blob;
            return store().local.set(obj)
              .then(function () { return writeSession(key, now); })
              .then(function () { return cleaned; });
          });
        });
      });
    });
  }

  /* Encrypted backup file: same blob format, opens with the passphrase. */
  function makeEncryptedBackup(profile, passphrase) {
    return encryptProfile(clean(profile), passphrase).then(function (blob) {
      return { kind: 'jobee-fill-encrypted-backup', v: 1, vault: blob };
    });
  }
  /* When already unlocked, reuse the session key + stored salt so the
     backup opens with the same passphrase, no re-typing needed. */
  function makeEncryptedBackupFromSession(profile, now) {
    now = now || Date.now();
    return readLocal().then(function (local) {
      if (!isVaultBlob(local.vault)) throw new Error('Passphrase lock is not on.');
      return sessionKeyIfFresh(now).then(function (key) {
        if (!key) throw lockedError();
        return encryptWithKey(key, clean(profile), b64ToBytes(local.vault.salt),
          Number(local.vault.iterations)).then(function (blob) {
          return { kind: 'jobee-fill-encrypted-backup', v: 1, vault: blob };
        });
      });
    });
  }
  function openEncryptedBackup(backup, passphrase) {
    if (!backup || backup.kind !== 'jobee-fill-encrypted-backup' || !isVaultBlob(backup.vault)) {
      return Promise.reject(new Error('Not an encrypted joBEE Fill backup.'));
    }
    return decryptProfile(backup.vault, passphrase).catch(function () {
      throw wrongPassError();
    }).then(clean);
  }

  function clearAll() {
    return store().local.remove(PROFILE_KEY)
      .then(function () { return store().local.remove(VAULT_KEY); })
      .then(clearSession);
  }

  var api = {
    PROFILE_KEY: PROFILE_KEY,
    VAULT_KEY: VAULT_KEY,
    SESSION_KEY: SESSION_KEY,
    ITERATIONS: ITERATIONS,
    AUTO_LOCK_MS: AUTO_LOCK_MS,
    configure: configure,
    status: status,
    loadProfile: loadProfile,
    saveProfile: saveProfile,
    enableLock: enableLock,
    unlock: unlock,
    lock: lock,
    disableLock: disableLock,
    changePassphrase: changePassphrase,
    makeEncryptedBackup: makeEncryptedBackup,
    makeEncryptedBackupFromSession: makeEncryptedBackupFromSession,
    openEncryptedBackup: openEncryptedBackup,
    clearAll: clearAll,
    isVaultBlob: isVaultBlob,
    _encryptProfile: encryptProfile,
    _decryptProfile: decryptProfile
  };

  global.JobeeVault = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
