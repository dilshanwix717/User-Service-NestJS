/**
 * @file public-internal.decorator.spec.ts
 * @description Unit tests for @PublicInternal() decorator — sets isPublicInternal metadata.
 */

import { Reflector } from '@nestjs/core';
import { PublicInternal, PUBLIC_INTERNAL_KEY } from '../../../src/decorators/public-internal.decorator';

describe('@PublicInternal() decorator', () => {
  it('should set isPublicInternal metadata to true on a method', () => {
    class TestController {
      @PublicInternal()
      liveness() {}
    }

    const reflector = new Reflector();
    const metadata = reflector.get<boolean>(PUBLIC_INTERNAL_KEY, TestController.prototype.liveness);
    expect(metadata).toBe(true);
  });

  it('should set isPublicInternal metadata on a class', () => {
    @PublicInternal()
    class PublicController {}

    const reflector = new Reflector();
    const metadata = reflector.get<boolean>(PUBLIC_INTERNAL_KEY, PublicController);
    expect(metadata).toBe(true);
  });

  it('should export PUBLIC_INTERNAL_KEY constant as "isPublicInternal"', () => {
    expect(PUBLIC_INTERNAL_KEY).toBe('isPublicInternal');
  });

  it('should not affect methods without the decorator', () => {
    class TestController {
      @PublicInternal()
      publicRoute() {}

      protectedRoute() {}
    }

    const reflector = new Reflector();
    expect(reflector.get<boolean>(PUBLIC_INTERNAL_KEY, TestController.prototype.protectedRoute)).toBeUndefined();
  });
});
