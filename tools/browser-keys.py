"""Send one shortcut to a disposable Chromium window under Xvfb."""

import ctypes
import sys


def main():
    x11 = ctypes.CDLL("libX11.so.6")
    xtest = ctypes.CDLL("libXtst.so.6")
    x11.XOpenDisplay.argtypes = [ctypes.c_char_p]
    x11.XOpenDisplay.restype = ctypes.c_void_p
    x11.XCloseDisplay.argtypes = [ctypes.c_void_p]
    x11.XStringToKeysym.argtypes = [ctypes.c_char_p]
    x11.XStringToKeysym.restype = ctypes.c_ulong
    x11.XKeysymToKeycode.argtypes = [ctypes.c_void_p, ctypes.c_ulong]
    x11.XKeysymToKeycode.restype = ctypes.c_uint
    x11.XSync.argtypes = [ctypes.c_void_p, ctypes.c_int]
    xtest.XTestFakeKeyEvent.argtypes = [
        ctypes.c_void_p,
        ctypes.c_uint,
        ctypes.c_int,
        ctypes.c_ulong,
    ]
    display = x11.XOpenDisplay(None)
    if not display:
        raise RuntimeError("Run the Chromium smoke script under xvfb-run.")
    try:
        keys = [
            x11.XKeysymToKeycode(display, x11.XStringToKeysym(name.encode()))
            for name in sys.argv[1:]
        ]
        if not keys or not all(keys):
            raise RuntimeError("Invalid X11 shortcut.")
        for key in keys:
            xtest.XTestFakeKeyEvent(display, key, 1, 0)
        for key in reversed(keys):
            xtest.XTestFakeKeyEvent(display, key, 0, 0)
        x11.XSync(display, 0)
    finally:
        x11.XCloseDisplay(display)


if __name__ == "__main__":
    main()
