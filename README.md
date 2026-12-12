# File Management System — Microservices

React + FastAPI microservices + MySQL (Amazon RDS) + S3 + Secrets Manager.
Designed for local Docker Compose first, then ECR/EKS.

## Services
- `frontend`: React/Vite UI
- `gateway`: Nginx reverse proxy (`/api/auth`, `/api/files`, `/api/audit`)
- `auth-service`: registration, login, JWT
- `files-service`: folders, file upload/download/delete; file bytes in S3, metadata in RDS
- `audit-service`: activity history
- `common`: shared settings, SQLAlchemy models, JWT helpers

## AWS configuration
- Region: `ap-south-1` (change it if your resources use another region)
- S3 bucket: set your own bucket name in Secrets Manager and the runtime IAM policy
- AWS CLI profile: set `AWS_PROFILE` in `.env` to a profile configured on your machine

## 1. Prepare AWS resources
1. In `ap-south-1`, create or select your S3 bucket and ensure Block Public Access is ON.
2. Create an RDS MySQL database (private is preferred for EKS; for initial laptop testing it must be reachable from your network). Database name: `filemanagement`.
3. Create a Secrets Manager secret named `file-management/app` with JSON:
   ```json
   {
     "DB_HOST": "YOUR-RDS-ENDPOINT",
     "DB_PORT": "3306",
     "DB_NAME": "filemanagement",
     "DB_USER": "fileapp_user",
     "DB_PASSWORD": "YOUR-STRONG-PASSWORD",
     "S3_BUCKET": "YOUR_BUCKET_NAME",
     "AWS_REGION": "ap-south-1",
     "JWT_SECRET": "REPLACE-WITH-A-LONG-RANDOM-SECRET"
   }
   ```
   Use a randomly generated JWT secret (at least 32 random bytes). Do not commit this JSON or your real credentials.
4. Replace `YOUR_BUCKET_NAME` and `ACCOUNT_ID` in the IAM policy templates with your own resource values. Create a least-privilege IAM policy for local testing and attach it to the permission set/role used by your AWS profile:
   - `secretsmanager:GetSecretValue` on the secret ARN for `file-management/app`
   - `s3:ListBucket` on your bucket ARN
   - `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject` on your bucket's object ARN
   - If the secret uses a customer-managed KMS key, also allow `kms:Decrypt` on that key.
   Avoid `s3:*` and `secretsmanager:*`.
5. RDS security group: for laptop testing allow TCP 3306 only from your current public IP temporarily. For EKS, allow 3306 only from the EKS worker/node security group or the dedicated application security group. Never expose MySQL to `0.0.0.0/0`.

## 2. Sign in to AWS locally
In PowerShell:
```powershell
aws sso login --profile YOUR_AWS_PROFILE
aws sts get-caller-identity --profile YOUR_AWS_PROFILE
```
Docker Compose mounts your local `.aws` folder read-only into the containers. The containers use the SSO profile; refresh the login when it expires.

## 3. Configure and run locally
Copy `.env.example` to `.env` and set `AWS_PROFILE` to your configured AWS CLI profile.
Make sure Docker Desktop is running, then:
```powershell
docker compose up --build -d
docker compose ps
docker compose logs -f auth-service files-service
```
Open http://localhost:3000

The API retrieves the secret from Secrets Manager at startup. Database tables are created automatically by the services. Test registration, login, folder creation, upload and download.

## 4. Build and push images to ECR
Create five repositories in `ap-south-1`:
`fileapp-auth`, `fileapp-files`, `fileapp-audit`, `fileapp-gateway`, `fileapp-frontend`.

Then authenticate and build/push (replace ACCOUNT_ID):
```powershell
$REGION="ap-south-1"
$ACCOUNT_ID="YOUR_12_DIGIT_ACCOUNT_ID"
$REGISTRY="$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com"
aws ecr get-login-password --region $REGION --profile $env:AWS_PROFILE | docker login --username AWS --password-stdin $REGISTRY

docker build -f services/auth/Dockerfile -t fileapp-auth:1.0 .
docker tag fileapp-auth:1.0 "$REGISTRY/fileapp-auth:1.0"
docker push "$REGISTRY/fileapp-auth:1.0"

docker build -f services/files/Dockerfile -t fileapp-files:1.0 .
docker tag fileapp-files:1.0 "$REGISTRY/fileapp-files:1.0"
docker push "$REGISTRY/fileapp-files:1.0"

docker build -f services/audit/Dockerfile -t fileapp-audit:1.0 .
docker tag fileapp-audit:1.0 "$REGISTRY/fileapp-audit:1.0"
docker push "$REGISTRY/fileapp-audit:1.0"

docker build -f gateway/Dockerfile -t fileapp-gateway:1.0 .
docker tag fileapp-gateway:1.0 "$REGISTRY/fileapp-gateway:1.0"
docker push "$REGISTRY/fileapp-gateway:1.0"

docker build -f frontend/Dockerfile -t fileapp-frontend:1.0 .
docker tag fileapp-frontend:1.0 "$REGISTRY/fileapp-frontend:1.0"
docker push "$REGISTRY/fileapp-frontend:1.0"
```

## 5. EKS deployment
1. Create an EKS cluster and worker capacity in the same region/VPC as RDS.
2. Ensure the cluster networking can reach the RDS endpoint and S3 (NAT gateway or S3 VPC endpoint).
3. Create Kubernetes namespace `file-management`.
4. Configure EKS Pod Identity or IRSA for the service account. Give it the same least-privilege Secrets Manager and S3 permissions described above. Do not mount laptop SSO credentials in EKS.
5. Create Kubernetes Secret `fileapp-runtime` containing `AWS_REGION=ap-south-1` and `AWS_SECRET_NAME=file-management/app`. This secret contains only the secret identifier, not the RDS password.
6. Update image placeholders in `k8s/deployment.yaml` with your ECR account ID and apply:
   ```powershell
   kubectl apply -f k8s/namespace.yaml
   kubectl apply -f k8s/service-account.yaml
   kubectl apply -f k8s/deployment.yaml
   kubectl apply -f k8s/service.yaml
   kubectl apply -f k8s/ingress.yaml
   ```
   Install AWS Load Balancer Controller before applying the ALB Ingress. Provide the frontend/API gateway through the ALB.
7. Configure RDS inbound rules for the EKS workload security group. Keep the RDS database private.

## API outline
- `POST /api/auth/register` `{ "name": "...", "email": "...", "password": "..." }`
- `POST /api/auth/login` `{ "email": "...", "password": "..." }`
- `GET /api/files/folders` (optional `parent_id`)
- `POST /api/files/folders` `{ "name": "...", "parent_id": null }`
- `DELETE /api/files/folders/{folder_id}` (only empty folders)
- `GET /api/files/items?folder_id=...`
- `POST /api/files/upload?folder_id=...` multipart field `file`
- `GET /api/files/download/{file_id}`
- `DELETE /api/files/{file_id}`
- `GET /api/audit`

## Notes
- This is a starter implementation. Before production: add email verification/password reset, rate limiting, malware scanning, upload size limits, stronger audit retention, CSRF strategy if using cookies, database migrations, backups, monitoring, and security review.
- The JWT is returned to the React app and stored in sessionStorage for this demo. Use short expiry and consider secure HttpOnly cookies for production.
- Never make the S3 bucket public. Downloads are streamed through the authenticated API in this starter.
