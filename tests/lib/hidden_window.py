# -*- coding: utf-8 -*-
"""tests/lib/hidden_window.py - run a command in a console window of its own, and CLOSE THAT WINDOW when told to.

Windows only. Closing a console's window is how the launcher and the operations manual say to stop the console, and
it is not a kill and not Ctrl-C: Windows calls a routine in each process attached to the console (CTRL_CLOSE_EVENT)
and ends the process when the routine returns, or after about five seconds. A suite can only kill its consoles or
send them Ctrl-C, so nothing drove that path until tests/log_survives.py 24.

The suite starts THIS script with a new, hidden console (CREATE_NEW_CONSOLE, the window not shown). It starts the
command in that same console - its output kept in a file, since nobody sees the window - writes the command's pid
beside the flag, waits for the flag file to appear, and then posts the window the message its X button posts. Windows
ends this script with the window; the command is what is being watched.

    python hidden_window.py <output file> <flag file> <command> [args...]
"""

import ctypes
import os
import subprocess
import sys
import time

WM_CLOSE = 0x0010


def main():
    out_path, flag = sys.argv[1], sys.argv[2]
    k32, u32 = ctypes.windll.kernel32, ctypes.windll.user32
    k32.GetConsoleWindow.restype = ctypes.c_void_p
    hwnd = k32.GetConsoleWindow()
    with open(out_path, "w") as out:
        p = subprocess.Popen(sys.argv[3:], stdout=out, stderr=subprocess.STDOUT)
        with open(flag + ".pid", "w") as f:
            f.write("%d %d" % (p.pid, hwnd or 0))
        while not os.path.exists(flag) and p.poll() is None:
            time.sleep(0.1)
        if p.poll() is None and hwnd:
            u32.PostMessageW(ctypes.c_void_p(hwnd), WM_CLOSE, 0, 0)
        time.sleep(30)                      # Windows ends this process with the window
    return 0


if __name__ == "__main__":
    sys.exit(main())
