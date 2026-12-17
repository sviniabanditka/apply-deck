FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY server.py .

EXPOSE 8080

ENV WHISPER_MODEL=medium \
    WHISPER_DEVICE=cpu \
    WHISPER_COMPUTE=int8 \
    PORT=8080

CMD ["python3", "server.py"]
