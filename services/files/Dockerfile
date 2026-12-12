
FROM python:3.12-slim

WORKDIR /app

COPY common/requirements.txt /app/common-requirements.txt
RUN pip install --no-cache-dir -r /app/common-requirements.txt

COPY services/files/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY common /app/common
COPY services/files /app/services/files

ENV PYTHONPATH=/app

EXPOSE 8002

CMD ["uvicorn", "services.files.main:app", "--host", "0.0.0.0", "--port", "8002"]
