import type { ContainerInsights } from '../../../aws-ecs';
import { Token } from '../../../core';
import type { CfnComputeEnvironment } from '../batch.generated';

/**
 * Render the `EcsSettings` of a Compute Environment.
 *
 * ECS uses lower case Container Insights values, Batch only accepts the same values in upper case.
 */
export function renderEcsSettings(containerInsights?: ContainerInsights): CfnComputeEnvironment.EcsSettingsProperty | undefined {
  if (containerInsights === undefined) {
    return undefined;
  }

  return {
    containerInsights: Token.isUnresolved(containerInsights) ? containerInsights : containerInsights.toUpperCase(),
  };
}
