import { AppController } from './app.controller.js';

describe('AppController', () => {
  it('reports that the server is running', () => {
    expect(new AppController().health()).toEqual({ status: 'ok' });
  });
});
