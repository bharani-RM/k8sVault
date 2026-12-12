# File Management System — Microservices

**Technology:** React + FastAPI + MySQL (Amazon RDS) + Amazon S3 + AWS Secrets Manager + Docker + Amazon ECR + Amazon EKS + Helm + DuckDNS.

Designed for local Docker Compose development first, followed by container deployment to AWS EKS.

**AWS Region:** `ap-south-1` (Mumbai)

---

# 1. Project architecture

## Services

| Component | Responsibility |
|---|---|
| Frontend | React/Vite user interface |
| Gateway | Nginx reverse proxy |
| Auth Service | Registration, login and JWT |
| Files Service | Folder management and file operations |
| Audit Service | Activity history |
| MySQL RDS | User information and file metadata |
| Amazon S3 | Actual file storage |
| Secrets Manager | Database credentials and JWT secret |
| Amazon ECR | Docker image registry |
| Amazon EKS | Kubernetes orchestration |
| AWS Load Balancer Controller | Creates and manages ALB |
| Helm | Installs Kubernetes applications and controllers |
| DuckDNS | Free dynamic DNS hostname |

## Architecture flow

```text
                   INTERNET
                       |
                       |
               DuckDNS Domain
                       |
                       |
             Public Entry Point
                       |
                 AWS ALB
                       |
                Nginx Gateway
                       |
          -------------------------
          |           |           |
       Auth        Files        Audit
      Service     Service      Service
          |           |
          |           |
          |       Amazon S3
          |
       MySQL RDS

          All services run inside
             Amazon EKS
```

---

# 2. Prepare AWS resources

## 2.1 Amazon S3

1. Open AWS Console.
2. Navigate to S3.
3. Create a bucket in `ap-south-1`.
4. Enable Block Public Access.
5. Enable bucket versioning.
6. Enable default encryption.
7. Keep the bucket private.

Save your bucket name.

## 2.2 Amazon RDS

Create an RDS MySQL database.

Recommended configuration:

- Engine: MySQL
- Database name: `filemanagement`
- Region: `ap-south-1`
- Public access: No (preferred for EKS deployment)
- Port: `3306`
- Security Group: Dedicated RDS security group

For initial laptop testing, use a temporary inbound rule allowing TCP 3306 from your current public IP only.

For EKS, allow TCP 3306 from the appropriate EKS workload security group.

Never expose MySQL to `0.0.0.0/0`.

## 2.3 AWS Secrets Manager

Create a secret named:

`file-management/app`

Secret type: Other type of secret.

JSON:

```json
{
  "DB_HOST": "YOUR-RDS-ENDPOINT",
  "DB_PORT": "3306",
  "DB_NAME": "filemanagement",
  "DB_USER": "fileapp_user",
  "DB_PASSWORD": "YOUR-STRONG-PASSWORD",
  "S3_BUCKET": "YOUR_BUCKET_NAME",
  "AWS_REGION": "ap-south-1",
  "JWT_SECRET": "YOUR-LONG-RANDOM-SECRET"
}
```

Generate a random JWT secret with at least 32 random bytes.

Never commit real credentials to GitHub.

## 2.4 IAM permissions

Create a least-privilege IAM policy.

Required permissions:

| AWS Service | Permissions |
|---|---|
| Secrets Manager | `secretsmanager:GetSecretValue` |
| S3 | `s3:ListBucket` |
| S3 | `s3:PutObject` |
| S3 | `s3:GetObject` |
| S3 | `s3:DeleteObject` |
| KMS | `kms:Decrypt` (only if required by your customer-managed key configuration) |

Use the secret ARN and bucket ARN as the resources in your policy.

For local development, attach the policy to the IAM role or permission set used by your AWS profile.

For EKS, use EKS Pod Identity or IRSA. Do not use your personal IAM user's access keys inside Kubernetes pods.

---

# 3. Sign in to AWS locally

Open PowerShell.

Check AWS CLI:

```powershell
aws --version
```

Sign in using your configured AWS SSO profile:

```powershell
aws sso login --profile docker-dev
```

Verify your identity:

```powershell
aws sts get-caller-identity --profile docker-dev
```

Check the region:

```powershell
aws configure get region --profile docker-dev
```

Set the profile for your current PowerShell session:

```powershell
$env:AWS_PROFILE = "docker-dev"
$env:AWS_DEFAULT_REGION = "ap-south-1"
```

---

# 4. Configure and run locally using Docker Compose

Navigate to your project directory.

```powershell
cd "D:\k cluster\file-management-microservices"
```

Copy the environment file:

```powershell
Copy-Item .env.example .env
```

Configure the following:

- AWS_PROFILE
- AWS_REGION
- AWS_SECRET_NAME

Use the appropriate AWS profile configured on your machine.

Ensure Docker Desktop is running.

Build and start:

```powershell
docker compose up --build -d
```

Check containers:

```powershell
docker compose ps
```

Check logs:

```powershell
docker compose logs -f auth-service files-service
```

Open:

http://localhost:3000

Test:

1. User registration.
2. User login.
3. Folder creation.
4. File upload.
5. File download.
6. File deletion.
7. Audit history.

The services retrieve application credentials from Secrets Manager.

Database tables are created automatically by the services in this starter implementation.

---

# 5. Create Amazon ECR repositories

Create five repositories in `ap-south-1`.

| Repository | Purpose |
|---|---|
| `fileapp-auth` | Authentication |
| `fileapp-files` | File management |
| `fileapp-audit` | Audit history |
| `fileapp-gateway` | Nginx gateway |
| `fileapp-frontend` | React frontend |

You can create them through AWS Console:

1. Open Amazon ECR.
2. Select Private repositories.
3. Click Create repository.
4. Enter the repository name.
5. Keep visibility private.
6. Create all five repositories.

## 5.1 Authenticate Docker with ECR

Set your AWS account ID:

```powershell
$REGION = "ap-south-1"
$ACCOUNT_ID = "YOUR_12_DIGIT_ACCOUNT_ID"
$REGISTRY = "$ACCOUNT_ID.dkr.ecr.$REGION.amazonaws.com"
```

Authenticate:

```powershell
aws ecr get-login-password `
  --region $REGION `
  --profile docker-dev |
docker login `
  --username AWS `
  --password-stdin $REGISTRY
```

## 5.2 Build and push images

Authentication:

```powershell
docker build -f services/auth/Dockerfile -t fileapp-auth:1.0 .
docker tag fileapp-auth:1.0 "$REGISTRY/fileapp-auth:1.0"
docker push "$REGISTRY/fileapp-auth:1.0"
```

Files:

```powershell
docker build -f services/files/Dockerfile -t fileapp-files:1.0 .
docker tag fileapp-files:1.0 "$REGISTRY/fileapp-files:1.0"
docker push "$REGISTRY/fileapp-files:1.0"
```

Audit:

```powershell
docker build -f services/audit/Dockerfile -t fileapp-audit:1.0 .
docker tag fileapp-audit:1.0 "$REGISTRY/fileapp-audit:1.0"
docker push "$REGISTRY/fileapp-audit:1.0"
```

Gateway:

```powershell
docker build -f gateway/Dockerfile -t fileapp-gateway:1.0 .
docker tag fileapp-gateway:1.0 "$REGISTRY/fileapp-gateway:1.0"
docker push "$REGISTRY/fileapp-gateway:1.0"
```

Frontend:

```powershell
docker build -f frontend/Dockerfile -t fileapp-frontend:1.0 .
docker tag fileapp-frontend:1.0 "$REGISTRY/fileapp-frontend:1.0"
docker push "$REGISTRY/fileapp-frontend:1.0"
```

Verify repositories:

```powershell
aws ecr describe-repositories `
  --region ap-south-1 `
  --profile docker-dev
```

Verify uploaded images:

```powershell
aws ecr list-images `
  --repository-name fileapp-auth `
  --region ap-south-1 `
  --profile docker-dev
```

Repeat for the other repositories.

---

# 6. Create and configure Amazon EKS

## 6.1 Install required tools

Install or verify:

- AWS CLI
- kubectl
- eksctl
- Helm
- Docker Desktop

Verify installations:

```powershell
aws --version
kubectl version --client
eksctl version
helm version
docker --version
```

## 6.2 Create an EKS cluster

If creating a new cluster, use:

```powershell
$CLUSTER = "file-management-eks"
$REGION = "ap-south-1"
```

For a new cluster using eksctl:

```powershell
eksctl create cluster `
  --name $CLUSTER `
  --region $REGION `
  --managed `
  --node-type t3.medium `
  --nodes 2 `
  --nodes-min 2 `
  --nodes-max 3
```

This creates a new cluster and its associated networking resources using eksctl defaults.

**Important:** If you already have an EKS cluster and VPC, do not execute the cluster creation command again. Use your existing cluster and its existing VPC.

For an existing cluster, set its name:

```powershell
$CLUSTER = "file-management-eks"
```

## 6.3 Connect kubectl to EKS

```powershell
aws eks update-kubeconfig `
  --region ap-south-1 `
  --name file-management-eks `
  --profile docker-dev
```

Check cluster connectivity:

```powershell
kubectl cluster-info
```

Check nodes:

```powershell
kubectl get nodes -o wide
```

Check cluster details:

```powershell
aws eks describe-cluster `
  --name file-management-eks `
  --region ap-south-1 `
  --profile docker-dev
```

## 6.4 Create Kubernetes namespace

```powershell
kubectl create namespace file-management
```

Check:

```powershell
kubectl get namespaces
```

---

# 7. Install Helm and AWS Load Balancer Controller

Helm manages Kubernetes applications and installations.

We will use Helm to install the AWS Load Balancer Controller.

The controller watches Kubernetes Ingress resources and creates AWS Application Load Balancers.

## 7.1 Add the AWS EKS Helm repository

```powershell
helm repo add eks https://aws.github.io/eks-charts
```

Update repositories:

```powershell
helm repo update
```

Search available chart versions:

```powershell
helm search repo eks/aws-load-balancer-controller --versions
```

## 7.2 Configure IAM OIDC provider

For IRSA-based installation, associate the cluster's OIDC provider:

```powershell
eksctl utils associate-iam-oidc-provider `
  --cluster file-management-eks `
  --region ap-south-1 `
  --approve
```

## 7.3 Create the AWS Load Balancer Controller IAM policy

Download the official IAM policy document from the AWS Load Balancer Controller documentation.

Create the policy:

```powershell
aws iam create-policy `
  --policy-name AWSLoadBalancerControllerIAMPolicy `
  --policy-document file://iam_policy.json `
  --profile docker-dev
```

If the policy already exists, reuse its ARN rather than creating another policy.

Set the account ID:

```powershell
$ACCOUNT_ID = "YOUR_12_DIGIT_ACCOUNT_ID"
```

## 7.4 Create the controller service account

```powershell
eksctl create iamserviceaccount `
  --cluster file-management-eks `
  --region ap-south-1 `
  --namespace kube-system `
  --name aws-load-balancer-controller `
  --attach-policy-arn arn:aws:iam::$ACCOUNT_ID:policy/AWSLoadBalancerControllerIAMPolicy `
  --approve `
  --override-existing-serviceaccounts
```

## 7.5 Install the controller using Helm

Set your VPC ID:

```powershell
$VPC_ID = "YOUR_VPC_ID"
```

Install:

```powershell
helm install aws-load-balancer-controller eks/aws-load-balancer-controller `
  --namespace kube-system `
  --set clusterName=file-management-eks `
  --set region=ap-south-1 `
  --set vpcId=$VPC_ID `
  --set serviceAccount.create=false `
  --set serviceAccount.name=aws-load-balancer-controller
```

Verify:

```powershell
kubectl get deployment -n kube-system aws-load-balancer-controller
```

Check pods:

```powershell
kubectl get pods -n kube-system
```

Check Helm:

```powershell
helm list -n kube-system
```

The controller must be running before applying the ALB Ingress.

---

# 8. Configure AWS Secrets Manager access for EKS

Use EKS Pod Identity or IRSA.

Recommended for this implementation: IRSA if the IAM service account is already configured.

Create a dedicated Kubernetes service account for the application.

The application IAM role must have:

- `secretsmanager:GetSecretValue` on `file-management/app`.
- `s3:ListBucket` on the application bucket.
- `s3:GetObject`, `s3:PutObject`, and `s3:DeleteObject` on the bucket objects.
- KMS decrypt permission only when required.

Associate the IAM role with the application service account.

Do not reuse the AWS Load Balancer Controller role for application permissions.

Create the Kubernetes runtime configuration.

`k8s/runtime-config.yaml`:

```yaml
apiVersion: v1
kind: Secret
metadata:
  name: fileapp-runtime
  namespace: file-management
type: Opaque
stringData:
  AWS_REGION: ap-south-1
  AWS_SECRET_NAME: file-management/app
```

Apply:

```powershell
kubectl apply -f k8s/runtime-config.yaml
```

This Kubernetes Secret contains the Secrets Manager identifier, not the database password.

---

# 9. Deploy the application to EKS

Update the image placeholders in your Kubernetes deployment files.

Example:

```yaml
image: ACCOUNT_ID.dkr.ecr.ap-south-1.amazonaws.com/fileapp-auth:1.0
```

Use the correct image for each service.

Ensure the deployment manifests configure:

- Namespace: `file-management`
- Service account: application service account
- AWS region: `ap-south-1`
- Secrets Manager secret identifier
- Appropriate container ports
- Kubernetes Services
- Readiness and liveness probes

## 9.1 Apply Kubernetes manifests

Namespace:

```powershell
kubectl apply -f k8s/namespace.yaml
```

Service account:

```powershell
kubectl apply -f k8s/service-account.yaml
```

Runtime configuration:

```powershell
kubectl apply -f k8s/runtime-config.yaml
```

Deployments:

```powershell
kubectl apply -f k8s/deployment.yaml
```

Services:

```powershell
kubectl apply -f k8s/service.yaml
```

Ingress:

```powershell
kubectl apply -f k8s/ingress.yaml
```

Apply the Ingress only after installing the AWS Load Balancer Controller.

## 9.2 Verify deployments

Check pods:

```powershell
kubectl get pods -n file-management
```

Check services:

```powershell
kubectl get svc -n file-management
```

Check deployments:

```powershell
kubectl get deployments -n file-management
```

Check Ingress:

```powershell
kubectl get ingress -n file-management
```

Check events:

```powershell
kubectl get events -n file-management --sort-by=.lastTimestamp
```

Check application logs:

```powershell
kubectl logs -n file-management deployment/auth-service
```

Replace `auth-service` with the actual deployment name if it differs.

---

# 10. Configure Application Load Balancer

The AWS Load Balancer Controller creates the ALB based on your Ingress configuration.

Your `k8s/ingress.yaml` should include the appropriate ALB annotations.

Example:

```yaml
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: file-management-ingress
  namespace: file-management
  annotations:
    kubernetes.io/ingress.class: alb
    alb.ingress.kubernetes.io/scheme: internet-facing
    alb.ingress.kubernetes.io/target-type: ip
    alb.ingress.kubernetes.io/listen-ports: '[{"HTTP":80}]'
spec:
  ingressClassName: alb
  rules:
    - http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: gateway-service
                port:
                  number: 80
```

Replace `gateway-service` and its port with the actual Kubernetes Service name and port in your project.

Check:

```powershell
kubectl describe ingress file-management-ingress -n file-management
```

Get the ALB hostname:

```powershell
kubectl get ingress -n file-management
```

The ADDRESS column will eventually contain an AWS ALB DNS hostname.

Example:

```text
k8svault-alb-123456.ap-south-1.elb.amazonaws.com
```

You can open this hostname in your browser once the load balancer is provisioned and the application is healthy.

For production, configure HTTPS with an ACM certificate and an HTTPS listener on port 443.

---

# 11. Configure DuckDNS domain

DuckDNS provides free dynamic DNS hostnames.

We will use:

`k8svault.duckdns.org`

## Important DNS limitation

DuckDNS updates A/AAAA records with IP addresses. It does not provide a reliable direct CNAME mapping to an AWS ALB hostname.

AWS ALB IP addresses can change.

Therefore, do not permanently configure DuckDNS with one of the ALB's current IP addresses.

For this guide, the DuckDNS approach uses a small EC2 reverse-proxy instance with a public IP.

The traffic flow becomes:

```text
Browser
   |
   |
k8svault.duckdns.org
   |
   |
DuckDNS
   |
   |
EC2 Reverse Proxy
   |
   |
AWS Application Load Balancer
   |
   |
Nginx Gateway
   |
   |
EKS Microservices
```

This adds an EC2 instance and potentially an Elastic IP, so it is an optional paid AWS component.

## 11.1 Create your DuckDNS hostname

1. Open https://www.duckdns.org/
2. Sign in.
3. Create a subdomain named `k8svault`.
4. Your domain becomes:

```text
k8svault.duckdns.org
```

5. Copy your DuckDNS token.
6. Keep the token private.

## 11.2 Prepare an EC2 reverse proxy

Create a small EC2 Linux instance.

Recommended:

- Region: `ap-south-1`
- OS: Ubuntu
- Instance type: A suitable small instance
- Public IPv4: Enabled
- Security Group: Allow HTTP 80 and HTTPS 443.
- SSH 22: Allow only your IP.

Allocate an Elastic IP if you want a stable public IPv4 address.

Associate it with the EC2 instance.

Remember that AWS charges for public IPv4 addresses, including Elastic IPs.

## 11.3 Update DuckDNS with the EC2 public IP

On your EC2 instance or a separate updater machine, run:

```bash
curl "https://www.duckdns.org/update?domains=k8svault&token=YOUR_DUCKDNS_TOKEN&ip="
```

A successful response should return:

```text
OK
```

Verify DNS:

```powershell
nslookup k8svault.duckdns.org
```

It should resolve to the EC2 public IP.

## 11.4 Install Nginx on the EC2 reverse proxy

Connect through SSH.

For Ubuntu:

```bash
sudo apt update
sudo apt install nginx -y
```

Start Nginx:

```bash
sudo systemctl enable nginx
sudo systemctl start nginx
```

## 11.5 Configure Nginx reverse proxy

Create a configuration file:

```bash
sudo nano /etc/nginx/sites-available/file-management
```

Example:

```nginx
server {
    listen 80;
    server_name k8svault.duckdns.org;

    location / {
        proxy_pass http://YOUR_ALB_DNS_NAME;

        proxy_set_header Host YOUR_ALB_DNS_NAME;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Replace `YOUR_ALB_DNS_NAME` with the actual ALB DNS hostname obtained from:

```powershell
kubectl get ingress -n file-management
```

Enable the configuration:

```bash
sudo ln -s /etc/nginx/sites-available/file-management /etc/nginx/sites-enabled/
```

Test:

```bash
sudo nginx -t
```

Reload:

```bash
sudo systemctl reload nginx
```

## 11.6 Enable HTTPS

Install Certbot:

```bash
sudo apt install certbot python3-certbot-nginx -y
```

Request an SSL certificate:

```bash
sudo certbot --nginx -d k8svault.duckdns.org
```

Follow the instructions.

Certbot will configure HTTPS using Let's Encrypt, subject to successful domain validation.

Test:

```text
https://k8svault.duckdns.org
```

For production, also configure the appropriate forwarded headers, secure cookie settings, and HTTPS behavior between the proxy and ALB.

---

# 12. Verify the complete application

Test the following after deployment.

| Test | Expected result |
|---|---|
| Open DuckDNS domain | React frontend loads |
| Register user | User stored in RDS |
| Login | JWT generated |
| Create folder | Folder metadata stored in RDS |
| Upload file | File stored in S3 |
| Download file | File retrieved from S3 |
| Delete file | S3 object and metadata handled correctly |
| Audit history | Activity recorded |
| Database connectivity | Services connect to private RDS |
| Secrets Manager | Application retrieves credentials |
| Kubernetes | Pods running successfully |
| ALB | Ingress routes traffic |
| HTTPS | Valid certificate |

Useful commands:

```powershell
kubectl get all -n file-management
```

```powershell
kubectl get ingress -n file-management
```

```powershell
kubectl get nodes
```

```powershell
helm list -A
```

```powershell
aws elbv2 describe-load-balancers --region ap-south-1 --profile docker-dev
```

---

# 13. Useful Helm commands

List installed Helm releases:

```powershell
helm list -A
```

List repositories:

```powershell
helm repo list
```

Update repositories:

```powershell
helm repo update
```

Check AWS Load Balancer Controller:

```powershell
helm status aws-load-balancer-controller -n kube-system
```

View installed chart:

```powershell
helm get values aws-load-balancer-controller -n kube-system
```

Upgrade controller:

```powershell
helm upgrade aws-load-balancer-controller eks/aws-load-balancer-controller `
  -n kube-system `
  --reuse-values
```

Uninstall controller:

```powershell
helm uninstall aws-load-balancer-controller -n kube-system
```

Only uninstall the controller when you intend to remove it. Do not uninstall it while the application still depends on its Ingress resources.

---

# 14. AWS networking architecture

The intended network layout:

```text
                         INTERNET
                             |
                             |
                     Internet Gateway
                             |
                 -----------------------
                 |                     |
            Public Subnet 1       Public Subnet 2
                 |                     |
                 |                 NAT Gateway
                 |                     |
             Application                |
             Load Balancer              |
                 |                     |
          -------------------------------
                       |
                  Private Subnets
                       |
                 EKS Worker Nodes
                       |
               Kubernetes Services
                       |
           --------------------------
           |                        |
       Application              S3 VPC Endpoint
           |
           |
        Private RDS
```

Important networking requirements:

- Public subnets: Internet-facing ALB.
- Private subnets: EKS worker nodes and RDS.
- Internet Gateway: Public subnet internet connectivity.
- NAT Gateway: Outbound internet access from private subnets when needed.
- S3 Gateway VPC Endpoint: Private access to S3 without routing S3 traffic through NAT.
- Security Groups: Restrict communication between ALB, EKS and RDS.

The EC2 DuckDNS reverse proxy is an additional public entry point and is not mandatory if you use the ALB DNS hostname directly.

---

# 15. Cleanup and cost control

When the project is no longer required, delete resources carefully.

Suggested cleanup sequence:

1. Remove the Kubernetes application Ingress.
2. Delete the application Kubernetes resources.
3. Remove the AWS Load Balancer Controller after no longer needed.
4. Delete the EKS cluster and managed node groups.
5. Delete RDS if no longer needed.
6. Delete NAT Gateways.
7. Release unused Elastic IPs.
8. Delete unused EC2 instances.
9. Delete unused load balancers.
10. Delete unused VPC endpoints.
11. Delete S3 objects and buckets if no longer needed.
12. Delete unused ECR repositories.
13. Delete unused Secrets Manager secrets.

Keep in mind:

- IAM users and policies are free.
- Security Groups are free.
- DuckDNS standard service is free.
- Helm and kubectl are free tools.
- EKS, EC2, RDS, NAT Gateway, ALB and certain networking resources can incur charges.
- Secrets Manager charges for stored secrets and API usage.
- S3 charges for storage and requests.

Before deleting a VPC, ensure all dependent resources, network interfaces, endpoints, gateways and load balancers have been removed.

---

# 16. Production improvements

Before treating the application as production-ready, add:

- Email verification.
- Password reset.
- Rate limiting.
- Malware scanning.
- File upload size restrictions.
- Database migrations.
- Automated database backups.
- Monitoring with Prometheus and Grafana.
- Centralized logs.
- Stronger audit retention.
- HTTPS enforcement.
- Secure HttpOnly cookies or an appropriate token strategy.
- Kubernetes resource requests and limits.
- Horizontal Pod Autoscaling.
- Container image vulnerability scanning.
- Kubernetes Network Policies.
- Database connection pooling.
- Disaster recovery planning.

**Final deployment stack:**

React + FastAPI + Nginx + Docker + ECR + EKS + Helm + AWS ALB + MySQL RDS + Amazon S3 + Secrets Manager + IAM + DuckDNS.
