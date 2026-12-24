package com.example.demo.shipping.service;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class ShippingSecurityService {

    private static final String AES_ALGO = "AES/GCM/NoPadding";
    private static final int GCM_TAG_BITS = 128;
    private static final int IV_LENGTH = 12;

    private final SecretKey encryptionKey;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, RateBucket> rateBuckets = new ConcurrentHashMap<>();

    public ShippingSecurityService(
            @Value("${app.security.encryption-key:}") String configuredKey,
            @Value("${app.security.api-key:}") String fallbackApiKey) {
        String material = (configuredKey != null && !configuredKey.isBlank())
                ? configuredKey
                : (fallbackApiKey != null && !fallbackApiKey.isBlank() ? fallbackApiKey : "awf-ephemeral-dev-shipping-key");
        this.encryptionKey = deriveAesKey(material);
    }

    private static SecretKey deriveAesKey(String rawMaterial) {
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] keyBytes = sha.digest(rawMaterial.getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(keyBytes, "AES");
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to initialize AES encryption key", ex);
        }
    }

    public String encryptCredential(String plaintext) {
        if (plaintext == null || plaintext.isBlank()) {
            return null;
        }
        try {
            byte[] iv = new byte[IV_LENGTH];
            secureRandom.nextBytes(iv);
            Cipher cipher = Cipher.getInstance(AES_ALGO);
            cipher.init(Cipher.ENCRYPT_MODE, encryptionKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            byte[] encrypted = cipher.doFinal(plaintext.trim().getBytes(StandardCharsets.UTF_8));
            byte[] combined = ByteBuffer.allocate(iv.length + encrypted.length).put(iv).put(encrypted).array();
            return Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to encrypt courier credential", ex);
        }
    }

    public String decryptCredential(String cipherText) {
        if (cipherText == null || cipherText.isBlank()) {
            return null;
        }
        try {
            byte[] decoded = Base64.getDecoder().decode(cipherText);
            ByteBuffer buffer = ByteBuffer.wrap(decoded);
            byte[] iv = new byte[IV_LENGTH];
            buffer.get(iv);
            byte[] encrypted = new byte[buffer.remaining()];
            buffer.get(encrypted);
            Cipher cipher = Cipher.getInstance(AES_ALGO);
            cipher.init(Cipher.DECRYPT_MODE, encryptionKey, new GCMParameterSpec(GCM_TAG_BITS, iv));
            return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            return null;
        }
    }

    public boolean verifyWebhookSignature(String payload, String providedSignature, String secret) {
        if (secret == null || secret.isBlank()) {
            return false;
        }
        if (providedSignature == null || providedSignature.isBlank()) {
            return false;
        }
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal((payload == null ? "" : payload).getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            String expectedHex = hex.toString();
            String expectedB64 = Base64.getEncoder().encodeToString(digest);
            String cleanSig = providedSignature.trim();
            return MessageDigest.isEqual(expectedHex.getBytes(StandardCharsets.UTF_8), cleanSig.toLowerCase().getBytes(StandardCharsets.UTF_8))
                    || MessageDigest.isEqual(expectedB64.getBytes(StandardCharsets.UTF_8), cleanSig.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ex) {
            return false;
        }
    }

    /**
     * Sliding 60-second window rate limiter to prevent abuse of PIN code serviceability endpoints.
     */
    public boolean allowPincodeRequest(String clientKey, int maxPerMinute) {
        String key = (clientKey == null || clientKey.isBlank()) ? "anonymous" : clientKey.trim();
        long now = System.currentTimeMillis();
        RateBucket bucket = rateBuckets.compute(key, (k, existing) -> {
            if (existing == null || now - existing.windowStartMs > 60_000L) {
                return new RateBucket(now, new AtomicInteger(1));
            }
            existing.count.incrementAndGet();
            return existing;
        });
        return bucket.count.get() <= maxPerMinute;
    }

    private record RateBucket(long windowStartMs, AtomicInteger count) {}
}
