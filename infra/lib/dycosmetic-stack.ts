import * as path from "node:path";
import {
  CfnOutput,
  CfnParameter,
  Duration,
  RemovalPolicy,
  Size,
  Stack,
  type StackProps,
} from "aws-cdk-lib";
import * as budgets from "aws-cdk-lib/aws-budgets";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as ecrAssets from "aws-cdk-lib/aws-ecr-assets";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as scheduler from "aws-cdk-lib/aws-scheduler";
import * as schedulerTargets from "aws-cdk-lib/aws-scheduler-targets";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import * as sqs from "aws-cdk-lib/aws-sqs";
import type { Construct } from "constructs";

export type DeploymentEnvironment = "staging" | "production";
export interface DyCosmeticStackProps extends StackProps {
  deploymentEnvironment: DeploymentEnvironment;
}

type TableDefinition = {
  id: string;
  partitionKey: dynamodb.Attribute;
  sortKey?: dynamodb.Attribute;
  ttlAttribute?: string;
};

export class DyCosmeticStack extends Stack {
  constructor(scope: Construct, id: string, props: DyCosmeticStackProps) {
    super(scope, id, props);
    const environment = props.deploymentEnvironment;
    const isProduction = environment === "production";
    const prefix = `dycosmetic-${environment}`;
    const sourceRoot = path.resolve(__dirname, "../..");
    const removalPolicy = isProduction ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY;

    const tableDefinitions: TableDefinition[] = [
      { id: "Products", partitionKey: { name: "id", type: dynamodb.AttributeType.STRING } },
      { id: "Inventory", partitionKey: { name: "productId", type: dynamodb.AttributeType.STRING } },
      { id: "InventoryMovements", partitionKey: { name: "productId", type: dynamodb.AttributeType.STRING }, sortKey: { name: "createdAtId", type: dynamodb.AttributeType.STRING } },
      { id: "Operations", partitionKey: { name: "idempotencyKey", type: dynamodb.AttributeType.STRING } },
      { id: "Carts", partitionKey: { name: "tokenHash", type: dynamodb.AttributeType.STRING }, ttlAttribute: "expiresAtEpoch" },
      { id: "Orders", partitionKey: { name: "id", type: dynamodb.AttributeType.STRING } },
      { id: "AuditLogs", partitionKey: { name: "id", type: dynamodb.AttributeType.STRING } },
      { id: "AdminUsers", partitionKey: { name: "email", type: dynamodb.AttributeType.STRING } },
      { id: "AdminSessions", partitionKey: { name: "tokenHash", type: dynamodb.AttributeType.STRING }, ttlAttribute: "expiresAtEpoch" },
      { id: "LoginAttempts", partitionKey: { name: "identifierHash", type: dynamodb.AttributeType.STRING }, ttlAttribute: "expiresAtEpoch" },
      { id: "Payments", partitionKey: { name: "id", type: dynamodb.AttributeType.STRING } },
      { id: "PaymentEvents", partitionKey: { name: "id", type: dynamodb.AttributeType.STRING } },
    ];

    const tables = new Map<string, dynamodb.Table>();
    for (const definition of tableDefinitions) {
      const table = new dynamodb.Table(this, `${definition.id}Table`, {
        tableName: `${prefix}-${toKebabCase(definition.id)}`,
        partitionKey: definition.partitionKey,
        sortKey: definition.sortKey,
        billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
        encryption: dynamodb.TableEncryption.AWS_MANAGED,
        deletionProtection: isProduction,
        pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
        timeToLiveAttribute: definition.ttlAttribute,
        removalPolicy,
      });
      tables.set(definition.id, table);
    }

    const receiptsBucket = new s3.Bucket(this, "ReceiptsBucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      lifecycleRules: [{
        id: "expire-old-receipt-versions",
        noncurrentVersionExpiration: Duration.days(isProduction ? 365 : 90),
        abortIncompleteMultipartUploadAfter: Duration.days(1),
      }],
      removalPolicy,
      autoDeleteObjects: !isProduction,
    });

    const applicationSecret = new secretsmanager.Secret(this, "ApplicationSecret", {
      secretName: `${prefix}/application`,
      description: "Configuración sensible de DyCosmetic; actualizar antes de habilitar staging público.",
      generateSecretString: {
        secretStringTemplate: JSON.stringify({
          bankTransferInstructions: "CONFIGURAR_ANTES_DEL_DESPLIEGUE",
        }),
        generateStringKey: "cronSecret",
        passwordLength: 48,
        excludePunctuation: true,
      },
    });

    const table = (name: string) => {
      const result = tables.get(name);
      if (!result) throw new Error(`Table ${name} was not created`);
      return result;
    };

    const webLogGroup = new logs.LogGroup(this, "WebLogGroup", {
      logGroupName: `/aws/lambda/${prefix}-web`,
      retention: isProduction ? logs.RetentionDays.THREE_MONTHS : logs.RetentionDays.ONE_MONTH,
      removalPolicy,
    });
    const siteUrl = String(this.node.tryGetContext("siteUrl") || "https://dycosmetic.com");
    const whatsappNumber = String(this.node.tryGetContext("whatsappNumber") || "593999209345");

    const webFunction = new lambda.DockerImageFunction(this, "WebFunction", {
      functionName: `${prefix}-web`,
      code: lambda.DockerImageCode.fromImageAsset(sourceRoot, {
        file: "Dockerfile.lambda",
        platform: ecrAssets.Platform.LINUX_AMD64,
        buildArgs: {
          NEXT_PUBLIC_SITE_URL: siteUrl,
          NEXT_PUBLIC_WHATSAPP_NUMBER: whatsappNumber,
        },
      }),
      architecture: lambda.Architecture.X86_64,
      memorySize: 1536,
      timeout: Duration.seconds(30),
      ephemeralStorageSize: Size.mebibytes(1024),
      logGroup: webLogGroup,
      environment: {
        NODE_ENV: "production",
        PORT: "3000",
        AWS_LWA_PORT: "3000",
        AWS_LWA_READINESS_CHECK_PATH: "/",
        AWS_LWA_INVOKE_MODE: "response_stream",
        DATA_PROVIDER: "dynamodb",
        DYNAMODB_PRODUCTS_TABLE: table("Products").tableName,
        DYNAMODB_INVENTORY_TABLE: table("Inventory").tableName,
        DYNAMODB_INVENTORY_MOVEMENTS_TABLE: table("InventoryMovements").tableName,
        DYNAMODB_OPERATIONS_TABLE: table("Operations").tableName,
        DYNAMODB_CARTS_TABLE: table("Carts").tableName,
        DYNAMODB_ORDERS_TABLE: table("Orders").tableName,
        DYNAMODB_AUDIT_LOGS_TABLE: table("AuditLogs").tableName,
        DYNAMODB_ADMIN_USERS_TABLE: table("AdminUsers").tableName,
        DYNAMODB_ADMIN_SESSIONS_TABLE: table("AdminSessions").tableName,
        DYNAMODB_LOGIN_ATTEMPTS_TABLE: table("LoginAttempts").tableName,
        DYNAMODB_PAYMENTS_TABLE: table("Payments").tableName,
        DYNAMODB_PAYMENT_EVENTS_TABLE: table("PaymentEvents").tableName,
        RECEIPTS_BUCKET: receiptsBucket.bucketName,
        BANK_TRANSFER_INSTRUCTIONS: applicationSecret.secretValueFromJson("bankTransferInstructions").unsafeUnwrap(),
        CRON_SECRET: applicationSecret.secretValueFromJson("cronSecret").unsafeUnwrap(),
        LOG_LEVEL: isProduction ? "INFO" : "DEBUG",
      },
      tracing: lambda.Tracing.ACTIVE,
    });

    for (const value of tables.values()) value.grantReadWriteData(webFunction);
    receiptsBucket.grantReadWrite(webFunction);
    applicationSecret.grantRead(webFunction);

    const functionUrl = webFunction.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.AWS_IAM,
      invokeMode: lambda.InvokeMode.RESPONSE_STREAM,
    });
    const distribution = new cloudfront.Distribution(this, "Distribution", {
      comment: `DyCosmetic ${environment}`,
      defaultBehavior: {
        origin: origins.FunctionUrlOrigin.withOriginAccessControl(functionUrl),
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        cachedMethods: cloudfront.CachedMethods.CACHE_GET_HEAD_OPTIONS,
        cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
        originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        compress: true,
      },
      minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      enableIpv6: true,
    });

    const expirationLogGroup = new logs.LogGroup(this, "ExpirationLogGroup", {
      logGroupName: `/aws/lambda/${prefix}-expire-reservations`,
      retention: isProduction ? logs.RetentionDays.THREE_MONTHS : logs.RetentionDays.ONE_MONTH,
      removalPolicy,
    });
    const expirationFunction = new lambdaNodejs.NodejsFunction(this, "ExpirationFunction", {
      functionName: `${prefix}-expire-reservations`,
      entry: path.join(sourceRoot, "infra/functions/expire-reservations.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(60),
      logGroup: expirationLogGroup,
      environment: {
        DYNAMODB_ORDERS_TABLE: table("Orders").tableName,
        DYNAMODB_INVENTORY_TABLE: table("Inventory").tableName,
        DYNAMODB_INVENTORY_MOVEMENTS_TABLE: table("InventoryMovements").tableName,
        DYNAMODB_OPERATIONS_TABLE: table("Operations").tableName,
      },
      bundling: { minify: true, sourceMap: true },
      tracing: lambda.Tracing.ACTIVE,
    });
    for (const name of ["Orders", "Inventory", "InventoryMovements", "Operations"]) {
      table(name).grantReadWriteData(expirationFunction);
    }

    const expirationDlq = new sqs.Queue(this, "ExpirationDeadLetterQueue", {
      queueName: `${prefix}-expiration-dlq`,
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      retentionPeriod: Duration.days(14),
    });
    new scheduler.Schedule(this, "ExpirationSchedule", {
      scheduleName: `${prefix}-expire-reservations`,
      description: "Libera inventario reservado cuya cotización venció.",
      schedule: scheduler.ScheduleExpression.rate(Duration.minutes(5)),
      timeWindow: scheduler.TimeWindow.off(),
      target: new schedulerTargets.LambdaInvoke(expirationFunction, {
        deadLetterQueue: expirationDlq,
        maxEventAge: Duration.hours(1),
        retryAttempts: 2,
      }),
    });

    const budgetEmail = new CfnParameter(this, "BudgetEmail", {
      type: "String",
      description: "Correo que recibirá alertas de presupuesto AWS.",
      allowedPattern: "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$",
    });
    new budgets.CfnBudget(this, "MonthlyBudget", {
      budget: {
        budgetName: `${prefix}-monthly-budget`,
        budgetType: "COST",
        timeUnit: "MONTHLY",
        budgetLimit: { amount: isProduction ? 15 : 5, unit: "USD" },
      },
      notificationsWithSubscribers: [
        {
          notification: {
            comparisonOperator: "GREATER_THAN",
            notificationType: "ACTUAL",
            threshold: 80,
            thresholdType: "PERCENTAGE",
          },
          subscribers: [{ subscriptionType: "EMAIL", address: budgetEmail.valueAsString }],
        },
        {
          notification: {
            comparisonOperator: "GREATER_THAN",
            notificationType: "FORECASTED",
            threshold: 100,
            thresholdType: "PERCENTAGE",
          },
          subscribers: [{ subscriptionType: "EMAIL", address: budgetEmail.valueAsString }],
        },
      ],
    });

    new CfnOutput(this, "StorefrontUrl", {
      value: `https://${distribution.distributionDomainName}`,
      description: "URL pública provisional de CloudFront.",
    });
    new CfnOutput(this, "ReceiptsBucketName", { value: receiptsBucket.bucketName });
    new CfnOutput(this, "ApplicationSecretName", { value: applicationSecret.secretName });
    new CfnOutput(this, "AdminUsersTableName", { value: table("AdminUsers").tableName });
  }
}

function toKebabCase(value: string) {
  return value.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}
