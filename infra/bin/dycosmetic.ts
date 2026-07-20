#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { DyCosmeticStack, type DeploymentEnvironment } from "../lib/dycosmetic-stack";

const app = new cdk.App();
const deploymentEnvironment = app.node.tryGetContext("environment") as DeploymentEnvironment | undefined;

if (!deploymentEnvironment || !["staging", "production"].includes(deploymentEnvironment)) {
  throw new Error("Indica un ambiente válido: -c environment=staging o -c environment=production");
}

new DyCosmeticStack(app, `DyCosmetic-${deploymentEnvironment}`, {
  deploymentEnvironment,
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION || "us-east-1",
  },
  description: `DyCosmetic serverless (${deploymentEnvironment})`,
});

app.synth();
