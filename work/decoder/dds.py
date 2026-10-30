"""DDS asset decoder, re-derived from the Ninja Rebirth binary.

Native routines (arm64 addresses in the Mach-O):
  0x100572054 decode, 0x100572124 table schedule + XOR,
  0x100572394 key setter, 0x100735d80 xxHash32 (seed 0) over ERROR_TMP_* keys.
"""
import struct, zlib

M32 = 0xFFFFFFFF
DELTA = 0x9E3779B9
KEY_STRINGS = [b"ERROR_TMP_1001", b"ERROR_TMP_9931", b"ERROR_TMP_0023", b"ERROR_TMP_5238"]


def xxh32(data, seed=0):
    P1, P2, P3, P4, P5 = 2654435761, 2246822519, 3266489917, 668265263, 374761393
    rotl = lambda x, r: ((x << r) | (x >> (32 - r))) & M32
    n, i = len(data), 0
    if n >= 16:
        v = [(seed + P1 + P2) & M32, (seed + P2) & M32, seed & M32, (seed - P1) & M32]
        while i + 16 <= n:
            for k in range(4):
                lane = struct.unpack_from("<I", data, i + 4 * k)[0]
                v[k] = (rotl((v[k] + lane * P2) & M32, 13) * P1) & M32
            i += 16
        h = (rotl(v[0], 1) + rotl(v[1], 7) + rotl(v[2], 12) + rotl(v[3], 18)) & M32
    else:
        h = (seed + P5) & M32
    h = (h + n) & M32
    while i + 4 <= n:
        h = (rotl((h + struct.unpack_from("<I", data, i)[0] * P3) & M32, 17) * P4) & M32
        i += 4
    while i < n:
        h = (rotl((h + data[i] * P5) & M32, 11) * P1) & M32
        i += 1
    h ^= h >> 15; h = (h * P2) & M32
    h ^= h >> 13; h = (h * P3) & M32
    h ^= h >> 16
    return h


def schedule(keys, s_init=0, z_init=0):
    """Literal model of 0x100572124's table builder.

    Memory layout (word index): M[0] = z slot, M[1+i] = A[i], M[1023] = S slot,
    which is the same word as A[1022]. M[1024] is the flag byte (not a table word).
    Returns the 1024 table words the XOR pass reads: M[0..1023].
    """
    M = [z_init] + [0] * 1025
    M[1023] = s_init
    total = 0
    for _ in range(6):
        total = (total + DELTA) & M32
        prev = M[0]
        t = M[1023]
        for i in range(1023):              # loop exits when x4 == 0x3ff
            w2 = total >> 2
            idx = (w2 ^ i) & 3
            w6 = M[i + 1]
            w7 = ((((w6 << 2) & M32) ^ (t >> 5)) + ((w6 >> 3) ^ ((t << 4) & M32))) & M32
            w19 = w6 ^ total
            t = (((w7 ^ ((keys[idx] ^ t) + w19)) & M32) + prev) & M32
            M[i] = t
            prev = w6
        prev = M[0]
        w2 = ((((prev << 2) & M32) ^ (t >> 5)) + ((prev >> 3) ^ ((t << 4) & M32))) & M32
        w3 = prev ^ total
        idx4 = 3 & ~(total >> 2) & 3
        t = (w2 ^ ((keys[idx4] ^ t) + w3)) & M32
        M[1023] = (t + M[1023]) & M32
    return M[:1024]


def xor_words(words, T):
    """0x100572124 tail: XOR words[c] with cycling table, 512 contiguous then step 64."""
    n = len(words)
    if n == 0:
        return words
    j = 0
    end = min(n, 512)
    for c in range(end):
        words[c] ^= T[j]
        j = 0 if j > 0x3FE else j + 1
    c = end
    while c < n:
        words[c] ^= T[j]
        j = 0 if j > 0x3FE else j + 1
        c += 64
    return words


_cache = {}


def table_for(keys):
    key = tuple(keys)
    if key not in _cache:
        _cache[key] = schedule(keys)
    return _cache[key]


def decode(data, keys=None):
    if keys is None:
        keys = [xxh32(s) for s in KEY_STRINGS]
    if data[:3] != b"DDS":
        raise ValueError("not DDS")
    flag = data[3]
    n = (len(data) - 8) // 4 if len(data) >= 8 else (len(data) - 5) // 4
    body = bytearray(data)
    words = list(struct.unpack_from("<%dI" % n, body, 8))
    xor_words(words, table_for(keys))
    struct.pack_into("<%dI" % n, body, 8, *words)
    size = struct.unpack_from("<I", body, 8)[0]
    if flag:
        out = zlib.decompress(bytes(body[12:]))
        if len(out) != size:
            raise ValueError("size mismatch %d != %d" % (len(out), size))
        return out
    return bytes(body[12:12 + size])
