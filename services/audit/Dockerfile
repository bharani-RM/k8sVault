FROM python:3.12-slim
WORKDIR /app
COPY common/requirements.txt /app/common-requirements.txt
RUN pip install --no-cache-dir -r /app/common-requirements.txt
COPY services/audit/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt
COPY common /app/common
COPY services/audit /app/services/audit
ENV PYTHONPATH=/app
EXPOSE 8003
CMD ["uvicorn", "services.audit.main:app", "--host", "0.0.0.0", "--port", "8003"]
