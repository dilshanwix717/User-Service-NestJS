/**
 * @file audit.decorator.spec.ts
 * @description Unit tests for @Audit() decorator — sets metadata key 'auditEvent'.
 */

import { Reflector } from '@nestjs/core';
import { Audit, AUDIT_KEY } from '../../../src/decorators/audit.decorator';

describe('@Audit() decorator', () => {
  it('should set the auditEvent metadata on a method', () => {
    class TestClass {
      @Audit('PROFILE_CREATED')
      testMethod() {}
    }

    const reflector = new Reflector();
    const metadata = reflector.get<string>(AUDIT_KEY, TestClass.prototype.testMethod);
    expect(metadata).toBe('PROFILE_CREATED');
  });

  it('should set different event types for different methods', () => {
    class TestClass {
      @Audit('PROFILE_UPDATED')
      updateMethod() {}

      @Audit('PROFILE_DELETED')
      deleteMethod() {}
    }

    const reflector = new Reflector();
    expect(reflector.get<string>(AUDIT_KEY, TestClass.prototype.updateMethod)).toBe('PROFILE_UPDATED');
    expect(reflector.get<string>(AUDIT_KEY, TestClass.prototype.deleteMethod)).toBe('PROFILE_DELETED');
  });

  it('should export AUDIT_KEY constant as "auditEvent"', () => {
    expect(AUDIT_KEY).toBe('auditEvent');
  });
});
