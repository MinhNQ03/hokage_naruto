#!/usr/bin/env python3
"""J402 — plist hạt cho tuyết chạm làng (Xmas.addTapSnow). Chạy lại = ghi đè res/xmas/tap_*.plist.
ParticleSystem.create(plist) chạy AN TOÀN trên JSB (đã dùng ở res/bigskill.plist, res/weishou.plist); chỉ `new` + setter mới SIGSEGV (J366).
Mô phỏng toàn bộ trong C++ ⇒ mỗi chạm chỉ setPosition + resetSystem, không tạo sprite/action JS."""
import os
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'client', 'res', 'xmas')

BASE = dict(angle=90, angleVariance=0, duration=0.05, startParticleSize=16, startParticleSizeVariance=0,
            finishParticleSize=12, finishParticleSizeVariance=0, gravityx=0, gravityy=0, maxParticles=1,
            maxRadius=0, maxRadiusVariance=0, minRadius=0, particleLifespan=1, particleLifespanVariance=0,
            rotatePerSecond=0, rotatePerSecondVariance=0, rotationStart=0, rotationStartVariance=0,
            rotationEnd=0, rotationEndVariance=0, sourcePositionVariancex=0, sourcePositionVariancey=0,
            sourcePositionx=0, sourcePositiony=0, speed=0, speedVariance=0,
            startColorAlpha=1, startColorBlue=1, startColorGreen=1, startColorRed=1,
            startColorVarianceAlpha=0, startColorVarianceBlue=0, startColorVarianceGreen=0, startColorVarianceRed=0,
            finishColorAlpha=0, finishColorBlue=1, finishColorGreen=1, finishColorRed=1,
            finishColorVarianceAlpha=0, finishColorVarianceBlue=0, finishColorVarianceGreen=0, finishColorVarianceRed=0,
            tangentialAccelVariance=0, tangentialAcceleration=0, radialAccelVariance=0, radialAcceleration=0,
            blendFuncSource=770, blendFuncDestination=771, emitterType=0, textureFileName='tap_flake.png')

SYSTEMS = {
    # chùm bung khi chạm: bắn lên/ngang rồi rơi, xoay, mờ dần (bản sprite cũ: 12 hạt, r 30–75, rơi 90–200)
    'tap_burst': dict(maxParticles=14, angleVariance=100, speed=170, speedVariance=70, gravityy=-280,
                      radialAcceleration=-60, tangentialAccelVariance=45, particleLifespan=1.8, particleLifespanVariance=0.5,
                      startParticleSize=17, startParticleSizeVariance=7, finishParticleSize=12, finishParticleSizeVariance=4,
                      rotationStartVariance=180, rotationEndVariance=360, startColorAlpha=0.95,
                      sourcePositionVariancex=6, sourcePositionVariancey=6),
    # ánh lấp lánh tâm chạm: 1 hạt 36→80 px, mờ trong 0.35 s, cộng sáng
    'tap_spark': dict(maxParticles=1, particleLifespan=0.35, startParticleSize=36, finishParticleSize=80,
                      startColorAlpha=0.9, blendFuncDestination=1, textureFileName='tap_sparkle.png'),
    # vệt khi kéo: phát liên tục theo ngón tay (duration -1), 40/1.4 ≈ 28 hạt/s
    'tap_trail': dict(maxParticles=40, duration=-1, angleVariance=180, speed=60, speedVariance=40, gravityy=-200,
                      tangentialAccelVariance=30, particleLifespan=1.4, particleLifespanVariance=0.4,
                      startParticleSize=13, startParticleSizeVariance=5, finishParticleSize=9, finishParticleSizeVariance=3,
                      rotationStartVariance=180, rotationEndVariance=360, startColorAlpha=0.9,
                      sourcePositionVariancex=8, sourcePositionVariancey=8),
}

def plist(d):
    rows = []
    for k, v in d.items():
        if isinstance(v, str): rows.append('<key>%s</key>\n<string>%s</string>' % (k, v))
        elif k in ('blendFuncSource', 'blendFuncDestination'): rows.append('<key>%s</key>\n<integer>%d</integer>' % (k, v))
        else: rows.append('<key>%s</key>\n<real>%f</real>' % (k, v))
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" '
            '"http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n<dict>\n' + '\n'.join(rows) + '\n</dict>\n</plist>\n')

for name, over in SYSTEMS.items():
    d = dict(BASE); d.update(over)
    with open(os.path.join(OUT, name + '.plist'), 'w') as f: f.write(plist(d))
    print('wrote', name + '.plist')
