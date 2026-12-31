package app.alo.nativeapp;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONObject;

/** Keystore-backed encryption: access and refresh tokens never appear as plain preferences. */
final class DeviceVault {
    private static final String KEY = "alo_native_auth_v1";
    private final SharedPreferences prefs;
    DeviceVault(Context context) {
        prefs = context.getApplicationContext().getSharedPreferences("alo_native_private_v1", Context.MODE_PRIVATE);
    }
    private synchronized SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (!store.containsAlias(KEY)) {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(KEY,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true).build());
            generator.generateKey();
        }
        return (SecretKey) store.getKey(KEY, null);
    }
    synchronized void put(String name, JSONObject value) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        cipher.updateAAD(("alo-native-v1:" + name).getBytes(StandardCharsets.UTF_8));
        byte[] bytes = cipher.doFinal(value.toString().getBytes(StandardCharsets.UTF_8));
        String record = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" +
            Base64.encodeToString(bytes, Base64.NO_WRAP);
        if (!prefs.edit().putString(name, record).commit()) throw new IllegalStateException("Speicherfehler");
    }
    synchronized JSONObject get(String name) throws Exception {
        String record = prefs.getString(name, null);
        if (record == null) return null;
        String[] parts = record.split(":", 2);
        if (parts.length != 2) throw new IllegalStateException("Speicherfehler");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128,
            Base64.decode(parts[0], Base64.NO_WRAP)));
        cipher.updateAAD(("alo-native-v1:" + name).getBytes(StandardCharsets.UTF_8));
        return new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)),
            StandardCharsets.UTF_8));
    }
    synchronized void remove(String name) {
        if (!prefs.edit().remove(name).commit()) {
            try {
                KeyStore store = KeyStore.getInstance("AndroidKeyStore");
                store.load(null);
                store.deleteEntry(KEY);
            } catch (Exception ignored) { throw new IllegalStateException("Lokale Sitzung konnte nicht entfernt werden."); }
        }
    }
}
