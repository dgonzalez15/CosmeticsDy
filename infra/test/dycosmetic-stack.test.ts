import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { describe, it } from "vitest";
import { DyCosmeticStack } from "../lib/dycosmetic-stack";

function template(environment: "staging" | "production" = "staging") {
  const app = new App({ context: { environment } });
  const stack = new DyCosmeticStack(app, `Test-${environment}`, {
    deploymentEnvironment: environment,
    env: { account: "111111111111", region: "us-east-1" },
  });
  return Template.fromStack(stack);
}

describe("DyCosmeticStack", () => {
  it("crea tablas bajo demanda, cifradas y con recuperación puntual", () => {
    const result = template();
    result.resourceCountIs("AWS::DynamoDB::Table", 12);
    result.hasResourceProperties("AWS::DynamoDB::Table", {
      BillingMode: "PAY_PER_REQUEST",
      SSESpecification: { SSEEnabled: true },
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
    });
  });

  it("mantiene privados los comprobantes y protege la URL Lambda con IAM", () => {
    const result = template();
    result.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: Match.anyValue(),
      VersioningConfiguration: { Status: "Enabled" },
    });
    result.hasResourceProperties("AWS::Lambda::Url", {
      AuthType: "AWS_IAM",
      InvokeMode: "RESPONSE_STREAM",
    });
  });

  it("programa expiraciones con reintentos y cola de errores", () => {
    const result = template();
    result.resourceCountIs("AWS::Scheduler::Schedule", 1);
    result.hasResourceProperties("AWS::Scheduler::Schedule", {
      FlexibleTimeWindow: { Mode: "OFF" },
      ScheduleExpression: "rate(5 minutes)",
      Target: Match.objectLike({
        RetryPolicy: { MaximumEventAgeInSeconds: 3600, MaximumRetryAttempts: 2 },
      }),
    });
    result.resourceCountIs("AWS::SQS::Queue", 1);
  });

  it("activa protección contra borrado en producción", () => {
    template("production").hasResourceProperties("AWS::DynamoDB::Table", {
      DeletionProtectionEnabled: true,
    });
  });
});
