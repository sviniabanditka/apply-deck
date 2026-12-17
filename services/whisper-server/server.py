"""Minimal whisper.cpp-server-compatible transcription endpoint.

The app's local STT provider posts multipart audio to /inference and expects
{"text": ...} back (the whisper.cpp `whisper-server` contract). This wraps
faster-whisper with the same shape so the copilot works fully locally.

Env: WHISPER_MODEL (default "medium"), WHISPER_DEVICE ("cpu"/"cuda"),
WHISPER_COMPUTE (default "int8" on CPU), PORT (default 8080).
"""
import os
import tempfile
import wave

import numpy as np
from flask import Flask, jsonify, request

app = Flask(__name__)

MODEL_NAME = os.environ.get("WHISPER_MODEL", "medium")
DEVICE = os.environ.get("WHISPER_DEVICE", "cpu")
COMPUTE = os.environ.get("WHISPER_COMPUTE", "int8")
PORT = int(os.environ.get("PORT", "8080"))

_model = None


def get_model():
    global _model
    if _model is None:
        from faster_whisper import WhisperModel

        _model = WhisperModel(
            MODEL_NAME, device=DEVICE, compute_type=COMPUTE
        )
    return _model


@app.get("/health")
def health():
    return jsonify({"status": "ok", "model": MODEL_NAME})


def decode_wav_pcm16(path):
    """Decode a PCM16 WAV to a float32 array at 16 kHz (the app's segments).

    Avoids the PyAV decode path entirely, whose version drift between
    faster-whisper and av releases has broken /inference before.
    """
    with wave.open(path, "rb") as wav:
        rate = wav.getframerate()
        channels = wav.getnchannels()
        width = wav.getsampwidth()
        frames = wav.readframes(wav.getnframes())
    if width != 2:
        raise ValueError("only PCM16 WAV is supported by the fast path")

    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    if channels > 1:
        audio = audio.reshape(-1, channels).mean(axis=1)

    if rate != 16000:
        target = np.arange(0, len(audio), rate / 16000)
        audio = np.interp(
            target, np.arange(len(audio)), audio
        ).astype(np.float32)
    return audio


@app.post("/inference")
def inference():
    upload = request.files.get("file")
    if upload is None:
        return jsonify({"error": "no file uploaded"}), 400

    language = request.form.get("language") or None
    if language == "auto":
        language = None

    suffix = os.path.splitext(upload.filename or "")[1] or ".wav"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        upload.save(tmp.name)
        tmp_path = tmp.name

    try:
        try:
            audio_input = decode_wav_pcm16(tmp_path)
        except Exception:
            audio_input = tmp_path
        segments, _info = get_model().transcribe(audio_input, language=language)
        text = "".join(segment.text for segment in segments).strip()
        return jsonify({"text": text})
    finally:
        os.unlink(tmp_path)


if __name__ == "__main__":
    # Warm the model (downloads into the cache volume on first start) so the
    # first copilot segment is not the slow one.
    get_model()
    app.run(host="0.0.0.0", port=PORT)
