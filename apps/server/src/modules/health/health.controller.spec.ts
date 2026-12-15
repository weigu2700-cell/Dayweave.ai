import { HealthController } from './health.controller.js';

describe('HealthController', () => {
  it('reports that the server is running', () => {
    expect(new HealthController().health()).toEqual({ status: 'ok' });
  });
});
