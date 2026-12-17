import { ServiceUnavailableException } from '@nestjs/common';
import type { Connection } from 'mongoose';
import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('keeps liveness independent of MongoDB connectivity', () => {
    const controller = new HealthController({ readyState: 0 } as Connection);

    expect(controller.live()).toEqual({
      status: 'ok',
      timestamp: expect.any(String),
    });
  });

  it('reports the API unavailable while MongoDB is disconnected', () => {
    const controller = new HealthController({ readyState: 0 } as Connection);

    expect(() => controller.check()).toThrow(ServiceUnavailableException);
  });

  it('reports healthy only when MongoDB is connected', () => {
    const controller = new HealthController({ readyState: 1 } as Connection);

    expect(controller.check()).toEqual({
      status: 'ok',
      database: 'connected',
      timestamp: expect.any(String),
    });
  });
});
