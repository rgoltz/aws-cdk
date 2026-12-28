import { ExpectedResult, IntegTest } from '@aws-cdk/integ-tests-alpha';
import { App, CfnParameter, DefaultStackSynthesizer, Duration, Stack } from 'aws-cdk-lib';
import { FargateComputeEnvironment } from 'aws-cdk-lib/aws-batch';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as cxapi from 'aws-cdk-lib/cx-api';

const INITIAL_MAX_VCPUS = 8;
const UPDATED_MAX_VCPUS = 16;

const app = new App({
  postCliContext: {
    [cxapi.BATCH_FARGATE_OMIT_UNSUPPORTED_UPDATE_PROPERTIES]: true,
  },
});
const stack = new Stack(app, 'batch-fargate-update-properties', {
  // Keeps the bootstrap version parameter out of the template, so that the stack update below only has one parameter
  synthesizer: new DefaultStackSynthesizer({ generateBootstrapVersionRule: false }),
});
const vpc = new ec2.Vpc(stack, 'Vpc', { natGateways: 0, restrictDefaultSecurityGroup: false });
const vpcSubnets = { subnetType: ec2.SubnetType.PUBLIC };
const maxvCpus = new CfnParameter(stack, 'MaxvCpus', { type: 'Number', default: INITIAL_MAX_VCPUS });

const defaultProps = new FargateComputeEnvironment(stack, 'DefaultProps', {
  vpc,
  vpcSubnets,
  maxvCpus: maxvCpus.valueAsNumber,
});

const ignoredProps = new FargateComputeEnvironment(stack, 'IgnoredProps', {
  vpc,
  vpcSubnets,
  maxvCpus: maxvCpus.valueAsNumber,
  replaceComputeEnvironment: false,
  terminateOnUpdate: true,
  updateTimeout: Duration.minutes(10),
  updateToLatestImageVersion: true,
});

const test = new IntegTest(app, 'BatchFargateUpdatePropertiesTest', {
  testCases: [stack],
  // The assertions update the stack themselves
  stackUpdateWorkflow: false,
});

// Batch only rejects updates, not the creation, so change a property of the deployed compute environments
const update = test.assertions.awsApiCall('CloudFormation', 'updateStack', {
  StackName: stack.stackName,
  UsePreviousTemplate: true,
  Parameters: [{ ParameterKey: maxvCpus.logicalId, ParameterValue: `${UPDATED_MAX_VCPUS}` }],
});

const updated = test.assertions.awsApiCall('CloudFormation', 'describeStacks', {
  StackName: stack.stackName,
}).expect(ExpectedResult.objectLike({
  Stacks: [{ StackStatus: 'UPDATE_COMPLETE' }],
})).waitForAssertions({
  interval: Duration.seconds(10),
  totalTimeout: Duration.minutes(5),
});

// The ARNs are the ones from before the update, so this also fails if the update replaces a compute environment
const describe = test.assertions.awsApiCall('Batch', 'describeComputeEnvironments', {
  computeEnvironments: [defaultProps.computeEnvironmentArn, ignoredProps.computeEnvironmentArn],
}).expect(ExpectedResult.objectLike({
  computeEnvironments: [
    { status: 'VALID', computeResources: { type: 'FARGATE', maxvCpus: UPDATED_MAX_VCPUS } },
    { status: 'VALID', computeResources: { type: 'FARGATE', maxvCpus: UPDATED_MAX_VCPUS } },
  ],
}));

update.next(updated).next(describe);

app.synth();
