FROM python:3.11-slim
WORKDIR /research
ENV PYTHONDONTWRITEBYTECODE=1 HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 HF_HUB_DISABLE_TELEMETRY=1
# CPU-only inference. Direct dependencies pinned for this research smoke;
# the workflow records the full resolved environment, not a production lock.
RUN python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.6.0 \
    && python -m pip install --no-cache-dir transformers==4.49.0 safetensors==0.5.3 Pillow==11.3.0
COPY research/moderation/evaluate.py research/moderation/test_evaluate.py research/moderation/smoke.py ./
COPY virtual-test/local-evidence/sample-preview.png ./sample-preview.png
ENTRYPOINT ["python","smoke.py"]
