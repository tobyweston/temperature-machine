describe('temperature-machine', () => {
  it('shows live temperatures by room, then by sensor', () => {
    cy.visit('/');
    cy.contains('.status', 'Live');
    cy.contains('.tile', 'bedroom1').find('.now').invoke('text').should('match', /^\d+\.\d°$/);
    cy.contains('.tile', 'loft').should('contain', 'Offline since');
    cy.contains('button', 'Sensors').click();
    cy.contains('.tile', 'bedroom1 2');
    cy.get('.plot canvas');
  });

  it('puts the readout beside the pointer', () => {
    cy.visit('/');
    cy.get('.u-over').trigger('mousemove', 'center').trigger('mousemove', 'center');
    cy.get('.readout').should('contain', 'bedroom1').then($readout => {
      expect($readout[0].getBoundingClientRect().left).to.be.greaterThan(100);
    });
  });

  it('reads the chart from the keyboard', () => {
    cy.visit('/');
    cy.get('.plot').focus().trigger('keydown', {key: 'ArrowLeft'});
    cy.get('.readout').should('be.visible');
  });

  it('drills down to a room and a sensor, and survives a reload', () => {
    cy.visit('/');
    cy.contains('.tile', 'bedroom1').click();
    cy.contains('h1', 'bedroom1');
    cy.contains('a', 'Sensor 2').click();
    cy.contains('h1', 'bedroom1 sensor 2');
    cy.reload();
    cy.contains('.hero', '28-041694e628ff');
  });

  it('lists everything in the dense view', () => {
    cy.visit('/#/dense');
    cy.get('.dense tbody tr').should('have.length', 6);
    cy.contains('.dense tr', 'loft').should('contain', 'offline');
  });

  it('charts 7 days when the server exports them', () => {
    const now = Math.floor(Date.now() / 1000);
    const data = Array.from({length: 168}, (_, i) => ({x: (now - (167 - i) * 3600) * 1000, y: '+3.0000000000E01'}));
    cy.intercept('/temperature-7-days.json', {body: [{label: 'study-sensor-1', data}]});
    cy.visit('/');
    cy.contains('button', '7d').click();
    cy.contains('.tile', 'study').should('contain', '30.0° to 30.0° in 7d');
    cy.get('.plot canvas');
  });

  it('falls back to the server\'s image, then to saying there isn\'t one', () => {
    cy.intercept('/temperature-7-days.png', {fixture: '../../public/favicon.png,null'});
    cy.visit('/');
    cy.contains('button', '7d').click();
    cy.get('.server-image img').should('be.visible');
    cy.contains('.tile', 'study').should('contain', 'in 24h');
    cy.contains('button', '30d').click();
    cy.contains('No chart for the last 30 days yet').should('be.visible');
  });

  it('says so when the connection drops, and recovers', () => {
    const sockets = [];
    cy.visit('/', {onBeforeLoad(window) {
      window.WebSocket = class extends window.WebSocket {
        constructor(...args) { super(...args); sockets.push(this); }
      };
    }});
    cy.contains('.status', 'Live').then(() => sockets[0].close());
    cy.contains('.status', 'Connection lost');
    cy.contains('.status', 'Live');
  });

  it('shows machines and their logs', () => {
    cy.visit('/#/system');
    cy.contains('tr', 'study').should('contain', '3.0-mock').contains('View log').click();
    cy.get('.log li').should('have.length', 200);
    cy.contains('Warnings and errors only').click();
    cy.get('.log li').first().should('not.contain', 'INFO');
  });

  it('explains when no sensors are reporting', () => {
    cy.intercept('/temperature.json', {body: []});
    cy.visit('/', {onBeforeLoad(window) {
      window.WebSocket = class { constructor() { setTimeout(() => this.onmessage({data: '{"measurements":[]}'}), 50); } close() {} };
    }});
    cy.contains('No sensors have reported');
  });
});
