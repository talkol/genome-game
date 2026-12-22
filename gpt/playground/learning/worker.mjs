// No cached catalogue or parent controls. Each request develops the supplied genome again.
import {learn} from './engine.mjs?v=1';
self.onmessage = ({data:{requestId,genome,options}}) => {
  try {
    const start = performance.now();
    const result = learn(genome,options);
    self.postMessage({requestId,result,ms:performance.now()-start});
  } catch (error) {
    self.postMessage({requestId,error:error.message});
  }
};
