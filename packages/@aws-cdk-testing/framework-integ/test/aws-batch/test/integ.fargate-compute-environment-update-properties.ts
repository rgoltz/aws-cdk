import { ExpectedResult, IntegTest } from '@aws-cdk/integ-tests-alpha';
import { App, Duration, Stack } from 'aws-cdk-lib';
import { FargateComputeEnvironment } from 'aws-cdk-lib/aws-batch';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as cxapi from 'aws-cdk-lib/cx-api';

const app = new App({
  postCliContext: {
    [cxapi.BATCH_FARGATE_OMIT_UNSUPPORTED_UPDATE_PROPERTIES]: true,
  },
});
const stack = new Stack(app, 'batch-fargate-update-properties');
const vpc = new ec2.Vpc(stack, 'Vpc', { natGateways: 0, restrictDefaultSecurityGroup: false });
const vpcSubnets = { subnetType: ec2.SubnetType.PUBLIC };

const defaultProps = new FargateComputeEnvironment(stack, 'DefaultProps', {
  vpc,
  vpcSubnets,
  maxvCpus: 8,
});

const ignoredProps = new FargateComputeEnvironment(stack, 'IgnoredProps', {
  vpc,
  vpcSubnets,
  maxvCpus: 8,
  replaceComputeEnvironment: false,
  terminateOnUpdate: true,
  updateTimeout: Duration.minutes(10),
  updateToLatestImageVersion: true,
});

const test = new IntegTest(app, 'BatchFargateUpdatePropertiesTest', {
  testCases: [stack],
});

// Both environments must be accepted by Batch, although the second one configures unsupported properties
for (const computeEnvironment of [defaultProps, ignoredProps]) {
  test.assertions.awsApiCall('Batch', 'describeComputeEnvironments', {
    computeEnvironments: [computeEnvironment.computeEnvironmentArn],
  }).expect(ExpectedResult.objectLike({
    computeEnvironments: [{
      status: 'VALID',
      computeResources: { type: 'FARGATE', maxvCpus: 8 },
    }],
  }));
}

app.synth();
