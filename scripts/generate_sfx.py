import math
import struct
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "assets" / "sfx"
ROOT.mkdir(parents=True, exist_ok=True)
RATE = 44100

def tone(duration, frequencies, volume=0.19, reverse=False):
    frames = bytearray()
    count = int(duration * RATE)
    for i in range(count):
        t = i / RATE
        attack = min(1.0, t / 0.012)
        release = min(1.0, (duration - t) / 0.055)
        envelope = attack * release
        sample = 0.0
        for index, base in enumerate(frequencies):
            frequency = base
            if reverse:
                frequency = base * (1.0 - 0.18 * t / duration)
            else:
                frequency = base * (1.0 + 0.08 * t / duration)
            sample += math.sin(2 * math.pi * frequency * t) * (0.75 if index == 0 else 0.25)
        sample = max(-1.0, min(1.0, sample * volume * envelope))
        frames.extend(struct.pack("<h", int(sample * 32767)))
    return frames

def write(name, duration, frequencies, volume=0.19, reverse=False):
    path = ROOT / f"{name}.wav"
    with wave.open(str(path), "wb") as output:
        output.setnchannels(1)
        output.setsampwidth(2)
        output.setframerate(RATE)
        output.writeframes(bytes(tone(duration, frequencies, volume, reverse)))

sounds = {
    "ui_press": (0.055, [520]),
    "ui_select": (0.09, [620, 760]),
    "navigation_transition": (0.14, [440, 554]),
    "transaction_expense": (0.16, [330, 277]),
    "transaction_income": (0.22, [440, 554, 659]),
    "savings_allocate": (0.28, [392, 494, 587]),
    "savings_withdraw": (0.26, [587, 494, 392]),
    "goal_complete": (0.72, [392, 494, 587, 784]),
    "budget_warning": (0.26, [330, 247]),
    "success": (0.30, [440, 554, 659]),
    "error": (0.18, [220, 196]),
    "delete": (0.12, [300, 240]),
    "undo": (0.16, [240, 360]),
}

for name, (duration, frequencies) in sounds.items():
    write(name, duration, frequencies, reverse=name == "savings_withdraw")

print(f"Generated {len(sounds)} PocketPal sound effects in {ROOT}")
