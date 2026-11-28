import os
import tempfile

# a stand-in for native-ui/out/classes.dex, tests never need the real panel
FAKE_DEX = os.path.join(tempfile.gettempdir(), "wzm_test_classes.dex")
if not os.path.isfile(FAKE_DEX):
    with open(FAKE_DEX, "wb") as f:
        f.write(b"dex\n039\0" + bytes(range(256)) * 4)
