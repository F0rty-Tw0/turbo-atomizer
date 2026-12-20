import { describe, expect, it } from 'vitest';

import type { WebServerFact } from '../../shared/atomizer/common/atomizer.type.ts';
import { WEB_SERVER_FACT_STUB } from '../test/stubs/web-server.stub.ts';
import { probeTargetOf } from './probe-target.util.ts';

describe('FEATURE: probe target', (): void => {
  describe('GIVEN a server with a url and a port', (): void => {
    it('WHEN its target is named THEN it is the url', (): void => {
      const fact: WebServerFact = { ...WEB_SERVER_FACT_STUB, port: 4000, url: 'http://127.0.0.1:4000/index.html' };

      const target = probeTargetOf(fact);

      expect(target).toBe('http://127.0.0.1:4000/index.html');
    });
  });

  describe('GIVEN a server with only a port', (): void => {
    it('WHEN its target is named THEN it is the port', (): void => {
      const fact: WebServerFact = { ...WEB_SERVER_FACT_STUB, port: 4000 };

      const target = probeTargetOf(fact);

      expect(target).toBe('port 4000');
    });
  });

  describe('GIVEN a server with neither url nor port', (): void => {
    it('WHEN its target is named THEN there is none', (): void => {
      const target = probeTargetOf(WEB_SERVER_FACT_STUB);

      expect(target).toBeUndefined();
    });
  });
});
