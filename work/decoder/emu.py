"""Run the native table builder + XOR (0x100572124) under unicorn with the real binary image."""
import struct, lief
from unicorn import Uc, UC_ARCH_ARM64, UC_MODE_ARM, UC_PROT_ALL
from unicorn.arm64_const import UC_ARM64_REG_X0, UC_ARM64_REG_X1, UC_ARM64_REG_X30, UC_ARM64_REG_SP
import os
BIN = os.path.join(os.path.dirname(__file__), "..", "ipa/Payload/Ninja Rebirth: Monster Reborn.app/Ninja Rebirth: Monster Reborn")
PAGE = 0x4000
_b = lief.parse(BIN)
SEGS = []
for seg in _b.segments:
    if seg.virtual_size == 0 or seg.virtual_address < 0x100000000:
        continue
    SEGS.append((seg.virtual_address, seg.virtual_size, bytes(seg.content)))
FN_TABLE = 0x100572124
RET_ADDR = 0x100572288    # 'ret' of the table function in the original binary
STACK = 0x20010000
DATA_BUF = 0x30000000
KEYS_ADDR = 0x100d6d980   # K[0..3] (zeroed __common, written by setter in real run)
S_ADDR = 0x100d6e98c
FLAG_ADDR = 0x100d6e990
TABLE_ADDR = 0x100d6d990  # M[0]: z slot, then table T[0..1023] at +4

def _align(x, a=PAGE):
    return (x + a - 1) & ~(a - 1)

def make_uc():
    uc = Uc(UC_ARCH_ARM64, UC_MODE_ARM)
    for va, size, content in SEGS:
        start = va & ~(PAGE - 1)
        end = _align(va + size)
        try:
            uc.mem_map(start, end - start, UC_PROT_ALL)
        except Exception:
            pass
        if content:
            uc.mem_write(va, content[:size])
    uc.mem_map(0x20000000, 0x20000, UC_PROT_ALL)
    uc.mem_map(DATA_BUF & ~(PAGE - 1), 0x400000, UC_PROT_ALL)
    return uc

def run_table(data_words, keys, uc=None):
    """keys: four u32 written to K. data_words: list of u32 for the buffer. Returns (words_after, table)."""
    if uc is None:
        uc = make_uc()
    for i, k in enumerate(keys):
        uc.mem_write(KEYS_ADDR + 4 * i, struct.pack("<I", k))
    uc.mem_write(S_ADDR, b"\0" * 4)
    uc.mem_write(TABLE_ADDR, b"\0" * (4 * 1025))
    uc.mem_write(FLAG_ADDR, b"\0")
    buf = struct.pack("<%dI" % len(data_words), *data_words)
    uc.mem_write(DATA_BUF, buf)
    uc.reg_write(UC_ARM64_REG_X0, DATA_BUF)
    uc.reg_write(UC_ARM64_REG_X1, len(data_words))
    uc.reg_write(UC_ARM64_REG_X30, RET_ADDR)
    uc.reg_write(UC_ARM64_REG_SP, STACK)
    uc.emu_start(FN_TABLE, RET_ADDR, timeout=60_000_000, count=50_000_000)
    out = struct.unpack("<%dI" % len(data_words), uc.mem_read(DATA_BUF, len(buf)))
    table = struct.unpack("<1024I", uc.mem_read(TABLE_ADDR + 4, 4096))
    return list(out), list(table), uc
