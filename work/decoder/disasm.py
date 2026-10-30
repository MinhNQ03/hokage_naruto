import sys, lief, capstone
BIN = "ipa/Payload/Ninja Rebirth: Monster Reborn.app/Ninja Rebirth: Monster Reborn"
b = lief.parse(BIN)
t = b.get_section("__text"); tb = bytes(t.content); tva = t.virtual_address
md = capstone.Cs(capstone.CS_ARCH_ARM64, capstone.CS_MODE_ARM)
def dump(start, end):
    for i in md.disasm(tb[start - tva:end - tva], start):
        print("%x %s %s" % (i.address, i.mnemonic, i.op_str))
if __name__ == "__main__":
    dump(int(sys.argv[1], 16), int(sys.argv[2], 16))
