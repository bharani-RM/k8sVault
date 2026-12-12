FROM python:3.12-slim
WORKDIR /app
COPY common/requirements.txt /app/common-requirements.txt
RUN pip install --no-cache-dir -r /app/common-requirements.txt
COPY services/auth/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt
COPY common /app/common
COPY services/auth /app/services/auth
ENV PYTHONPATH=/app
EXPOSE 8001
CMD ["uvicorn", "services.auth.main:app", "--host", "0.0.0.0", "--port", "8001"]
