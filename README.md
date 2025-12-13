# TechHealth Inc. Infrastructure Modernization Project

## 🏥 Project Overview

This project modernizes TechHealth Inc.'s patient portal infrastructure by migrating from manual AWS Console deployments to Infrastructure as Code (IaC) using AWS CDK and TypeScript. The solution transforms a 5-year-old manually managed infrastructure into a secure, scalable, and version-controlled cloud architecture.

![TechHealth Architecture](Images/techhealth_ultra_simple.png)

## 🎯 Business Challenge

**Legacy Infrastructure Issues:**
- All infrastructure created manually via AWS Console
- No version control of infrastructure changes
- Difficult to replicate environments
- Hard to track infrastructure modifications
- No automated testing capabilities
- Outdated documentation

**Security Concerns:**
- Basic VPC setup with all resources in public subnets
- No proper network segmentation
- Manual security group configurations
- Resources spread across AZs without organization

## 🏗️ Solution Architecture

### Infrastructure Components

```
┌─────────────────────────────────────────────────────────────┐
│                        TechHealth VPC                       │
│                     (10.0.0.0/16)                         │
├─────────────────────┬───────────────────────────────────────┤
│   Public Subnet     │            Private Subnet             │
│   (10.0.1.0/24)     │           (10.0.2.0/24)             │
│                     │                                       │
│  ┌─────────────┐    │         ┌─────────────────┐          │
│  │    EC2      │    │         │   RDS MySQL     │          │
│  │  t3.micro   │────┼────────▶│   t3.micro      │          │
│  │ Patient     │    │         │ Multi-AZ        │          │
│  │ Portal      │    │         │ Private Access  │          │
│  └─────────────┘    │         └─────────────────┘          │
│                     │                                       │
│  Internet Gateway   │         No Internet Access           │
└─────────────────────┴───────────────────────────────────────┘
```

### Key Features Implemented

✅ **Network Security**
- VPC with proper public/private subnet segmentation
- EC2 in public subnet for web application access
- RDS in private isolated subnet for data protection
- Security groups with least privilege access

✅ **Infrastructure as Code**
- AWS CDK with TypeScript for type safety
- Version-controlled infrastructure definitions
- Repeatable deployments across environments
- Automated resource provisioning

✅ **Security Best Practices**
- Database credentials stored in AWS Secrets Manager
- EC2 key pairs managed through Secrets Manager
- IAM roles with minimal required permissions
- Security groups instead of NACLs for granular control

✅ **Cost Optimization**
- t3.micro instances (free tier eligible)
- No NAT Gateways (cost-saving measure)
- Multi-AZ RDS for high availability without additional compute costs

## 🚀 Quick Start

### Prerequisites

- AWS CLI configured with appropriate permissions
- Node.js (v18 or later)
- AWS CDK CLI installed globally: `npm install -g aws-cdk`

### Installation & Deployment

1. **Clone and setup the project:**
```bash
git clone <repository-url>
cd techhealth_migration
npm install
```

2. **Configure AWS CDK (first time only):**
```bash
npx cdk bootstrap
```

3. **Deploy the infrastructure:**
```bash
npm run build
npx cdk deploy
```

4. **Verify deployment:**
```bash
# Check stack status
npx cdk list

# View synthesized CloudFormation template
npx cdk synth
```

## 🔧 Available Commands

| Command | Description |
|---------|-------------|
| `npm run build` | Compile TypeScript to JavaScript |
| `npm run watch` | Watch for changes and compile automatically |
| `npm run test` | Run Jest unit tests |
| `npx cdk deploy` | Deploy stack to AWS account/region |
| `npx cdk diff` | Compare deployed stack with current state |
| `npx cdk synth` | Generate CloudFormation template |
| `npx cdk destroy` | Remove all deployed resources |

## 🧪 Testing & Validation

### Step 1: Infrastructure Verification

```bash
# List deployed resources
aws cloudformation describe-stacks --stack-name TechhealthMigrationStack

# Verify VPC creation
aws ec2 describe-vpcs --filters "Name=tag:Name,Values=TechhealthMigrationStack/th-VPC"
```

### Step 2: EC2 Access Testing

```bash
# Get EC2 instance details
EC2_INSTANCE_ID=$(aws cloudformation describe-stacks \
  --stack-name TechhealthMigrationStack \
  --query 'Stacks[0].Outputs[?OutputKey==`EC2InstanceId`].OutputValue' \
  --output text)

# Retrieve private key from Secrets Manager
aws secretsmanager get-secret-value \
  --secret-id th-ec2-keypair \
  --query SecretString \
  --output text > ec2-key.pem

chmod 400 ec2-key.pem

# SSH to EC2 instance
ssh -i ec2-key.pem ec2-user@<ec2-public-ip>
```

### Step 3: Database Connectivity Testing

**On the EC2 instance:**

```bash
# Retrieve database credentials
DB_SECRET=$(aws secretsmanager get-secret-value \
  --secret-id th-Database-Credentials \
  --query SecretString \
  --output text)

# Extract password (requires jq)
DB_PASSWORD=$(echo $DB_SECRET | jq -r '.password')

# Get RDS endpoint
RDS_ENDPOINT=$(aws cloudformation describe-stacks \
  --stack-name TechhealthMigrationStack \
  --query 'Stacks[0].Outputs[?OutputKey==`RDSEndpoint`].OutputValue' \
  --output text)

# Test MySQL connection
mysql -h $RDS_ENDPOINT -u admin -p$DB_PASSWORD thPatientsDB
```

### Step 4: Security Validation

```bash
# Verify RDS is not publicly accessible
aws rds describe-db-instances \
  --query 'DBInstances[0].PubliclyAccessible'
# Should return: false

# Test that RDS is not accessible from internet (should fail)
mysql -h $RDS_ENDPOINT -u admin -p$DB_PASSWORD thPatientsDB
# Expected: Connection timeout (this is correct!)
```

## 🔐 Security Configuration

### Security Groups

**EC2 Security Group (th-EC2-SG):**
- Inbound: SSH (port 22) from any IPv4
- Inbound: HTTP (port 80) from any IPv4
- Outbound: All traffic allowed

**RDS Security Group (th-RDS-SG):**
- Inbound: MySQL (port 3306) from EC2 Security Group only
- Outbound: All traffic allowed

### IAM Roles

**EC2 Role (th-EC2-RDS-Service):**
- AmazonSSMManagedInstanceCore policy for Systems Manager access
- Allows secure management without SSH access

### Secrets Management

- **Database Credentials:** Stored in AWS Secrets Manager as `th-Database-Credentials`
- **EC2 Key Pair:** Managed through `cdk-ec2-key-pair` construct

## 💰 Cost Considerations

**Estimated Monthly Costs (US East-1):**
- EC2 t3.micro: ~$8.50/month (free tier: $0 for first 12 months)
- RDS t3.micro: ~$15.00/month
- VPC components: ~$0.00 (no NAT Gateway)
- **Total: ~$23.50/month** (or ~$15/month with free tier)

**Cost Optimization Features:**
- Free tier eligible instance types
- No NAT Gateway deployment
- Efficient resource sizing
- Easy cleanup with `cdk destroy`

## 🛠️ Troubleshooting

### Common Issues

**Deployment Fails:**
```bash
# Check CDK bootstrap status
npx cdk bootstrap --show-template

# Verify AWS credentials
aws sts get-caller-identity
```

**RDS Connection Issues:**
```bash
# Verify security group rules
aws ec2 describe-security-groups --group-names Techhealth-RDS-SG

# Check RDS endpoint
aws rds describe-db-instances --db-instance-identifier <instance-id>
```

**SSH Connection Fails:**
```bash
# Check EC2 security group
aws ec2 describe-security-groups --group-names Techhealth-EC2-SG

# Verify key pair permissions
ls -la ec2-key.pem
# Should show: -r-------- (400 permissions)
```

## 🧹 Cleanup Process

### Complete Resource Removal

```bash
# Destroy all resources
npx cdk destroy

# Confirm destruction when prompted
# Expected cleanup time: 5-10 minutes

# Verify cleanup
aws cloudformation describe-stacks --stack-name TechhealthMigrationStack
# Should return: Stack does not exist
```

## 📊 Architecture Benefits

### Before (Manual Console Management)
- ❌ No version control
- ❌ Manual error-prone deployments
- ❌ Inconsistent environments
- ❌ Poor security practices
- ❌ Difficult to replicate

### After (CDK Infrastructure as Code)
- ✅ Version-controlled infrastructure
- ✅ Automated, consistent deployments
- ✅ Proper network segmentation
- ✅ Security best practices implemented
- ✅ Easy environment replication
- ✅ Cost-optimized architecture

## 📋 Testing Checklist

Use this checklist to verify successful deployment:

- [ ] CDK deployment completed without errors
- [ ] VPC created with public and private subnets
- [ ] EC2 instance running in public subnet
- [ ] RDS instance running in private subnet
- [ ] Security groups configured correctly
- [ ] SSH access to EC2 instance works
- [ ] MySQL client installed on EC2
- [ ] Database credentials retrieved from Secrets Manager
- [ ] EC2 can connect to RDS database
- [ ] RDS is not accessible from internet
- [ ] All resources tagged appropriately

## 🎯 Success Criteria

Your deployment is successful when:

1. **Infrastructure Deployed:** All AWS resources created via CDK
2. **Network Security:** RDS isolated in private subnet
3. **Application Connectivity:** EC2 can reach RDS on port 3306
4. **Security Compliance:** No direct internet access to database
5. **Credential Management:** All secrets stored in AWS Secrets Manager
6. **Reproducibility:** Infrastructure can be destroyed and recreated consistently

## 📚 Additional Resources

- [AWS CDK Developer Guide](https://docs.aws.amazon.com/cdk/v2/guide/)
- [AWS VPC Best Practices](https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-best-practices.html)
- [RDS Security Best Practices](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_BestPractices.Security.html)

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

**Project Status:** ✅ Production Ready  
**Last Updated:** December 2024  
**Maintainer:** Cloud Engineering Team

**Remember:** Always run `npx cdk destroy` after testing to avoid unnecessary AWS charges!
