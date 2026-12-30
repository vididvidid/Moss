#!/usr/bin/env python3

import json
import struct
import sys


def main():
    source = sys.stdin.buffer
    header = source.read(4)
    if len(header) != 4:
        return
    length = struct.unpack("=I", header)[0]
    if length > 65536:
        return
    try:
        message = json.loads(source.read(length))
        text = message.get("text") if isinstance(message, dict) else None
        result = {"text": text} if isinstance(text, str) else {"error": "Expected text."}
    except (UnicodeDecodeError, ValueError):
        result = {"error": "Expected a JSON message."}
    response = json.dumps(result).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("=I", len(response)) + response)
    sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()
