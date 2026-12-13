FROM python:3.13-slim-bookworm
WORKDIR /opt/voice
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates libgomp1 \
 && rm -rf /var/lib/apt/lists/* \
 && python -m pip install --no-cache-dir vosk==0.3.45 \
 && python -m pip check
ENV PYTHONDONTWRITEBYTECODE=1 IGROLET_VOICE_CACHE=/opt/voice
COPY tools/local-dictation/server.py ./server.py
RUN python -c "from server import prepare_model; prepare_model()"
USER 10001:10001
CMD ["python", "-u", "/opt/voice/server.py"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=35s CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8790/api/dictation/health', timeout=2).close()"]
