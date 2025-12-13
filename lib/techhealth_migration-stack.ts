import * as cdk from 'aws-cdk-lib/core';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import { KeyPair } from 'cdk-ec2-key-pair';
import { Construct } from 'constructs';

export class TechhealthMigrationStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const vpc = new ec2.Vpc(this, 'th-VPC', { // Establish VPC and its name
      maxAzs: 2, // Define 2 Availbility Zones
      subnetConfiguration: [
        {
          name:'th-PublicSubnet', // Established Public Subnet for future EC2
          subnetType: ec2.SubnetType.PUBLIC,
          cidrMask: 24,
        },
        {
          name: 'th-PrivateSubnet',  // Established Private Subnet for RDS 
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED, 
          cidrMask: 24,
        },
      ], 
      });

      // Create Security Group for EC2 Instance Access 
      const ec2SecurityGroup = new ec2.SecurityGroup(this, 'th-EC2-SG', {
        vpc, 
        securityGroupName: 'Techhealth-EC2-SG',
        description: 'Security Group for EC2 Instance',
        allowAllOutbound: true 
      });

      // Adding SSH and HTTP Access to EC2 Security Group
      ec2SecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(22), 'Allow SSH Access');
      ec2SecurityGroup.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(80), 'Allow HTTP');
    
      // Create Security Group for RDS Instance 
      const rdsSecurityGroup = new ec2.SecurityGroup(this, 'th-RDS-SG', {
        vpc,
        securityGroupName: 'Techhealth-RDS-SG',
        description: 'Security Group for RDS Instance',
        allowAllOutbound: true,
      });

      // Adding MySQL Access to RDS Instance from EC2
      rdsSecurityGroup.addIngressRule(ec2SecurityGroup, ec2.Port.tcp(3306), 'Allow MySQL from EC2');

      // Create IAM Role for EC2 to Access RDS Instance
      const ec2Role = new iam.Role(this, 'th-EC2-Role', {
        assumedBy: new iam.ServicePrincipal('ec2.amazonaws.com'),
        roleName: 'th-EC2-RDS-Service',
      })

      // Added Policy to grant SSM Access to EC2 Role to reach RDS Instance
      ec2Role.addManagedPolicy(iam.ManagedPolicy.fromAwsManagedPolicyName('AmazonSSMManagedInstanceCore'));

      // Create the Key Pair and store it in Secrets Manager
      const myKeypair = new KeyPair(this, 'th-EC2-KeyPair', {
        keyPairName: 'th-ec2-keypair', // Name of the Key Pair
        description: 'Key Pair for accesing EC2 Instance',
        storePublicKey: true, // True to Store Public in Secrets Manager
      });

      // Create User Data Var for Bash commands to Install MySQL client on EC2 Instance
      const userData = ec2.UserData.forLinux();
      userData.addCommands(
        '#!/bin/bash',
        'sudo yum -y update',
        'sudo yum install mariadb -y',
      );

      // Create Ec2 Instance 
      const ec2instance = new ec2.Instance(this, 'th-EC2-Server', {
        vpc,
        vpcSubnets: {
          subnetType: ec2.SubnetType.PUBLIC,
          },
        instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
        machineImage: ec2.MachineImage.latestAmazonLinux2(),
        securityGroup: ec2SecurityGroup,
        keyPair: myKeypair, // Assigned Key Pair to the Instance 
        userData,
        role: ec2Role,
      });

      // Creating and Storing DB Credentials in Secret Manager 
      const dbCredSecret = new secretsmanager.Secret(this, 'th-DB-secret', {
        secretName: 'th-Database-Credentials', // Secrets Name
        generateSecretString: {
          secretStringTemplate: JSON.stringify({ username: 'admin'}), // Specifies Username in Secret
          excludeCharacters: '"@/\\', // Excludes the specify characters
          generateStringKey: 'password', // Random generate and store in password field
        },
      });

      // Create RDS Instance for Client DB
      const RSDInstance = new rds.DatabaseInstance(this, 'th-RDS-Server', {
        engine: rds.DatabaseInstanceEngine.mysql({  // Declaring MYSQL Version to use
          version: rds.MysqlEngineVersion.VER_8_0_43,
        }),
        vpc,
        vpcSubnets: {
          subnetType: ec2.SubnetType.PRIVATE_ISOLATED, // Placing DB in Private Subnet
        },
        securityGroups: [rdsSecurityGroup],
        instanceType: ec2.InstanceType.of(ec2.InstanceClass.T3, ec2.InstanceSize.MICRO),
        databaseName: 'thPatientsDB',
        credentials: rds.Credentials.fromSecret(dbCredSecret),
        multiAz: true, // Enables Multi AZ, meaning deploy DB in different AZs 
        allocatedStorage: 20,
        removalPolicy: cdk.RemovalPolicy.DESTROY // Deletes the DB on a cDK Destroy Request
      });
  }
}
