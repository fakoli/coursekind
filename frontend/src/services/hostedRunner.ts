import type { ExecutionResult } from './codeExecution';

// A sandboxed srcdoc has an opaque origin. Only fixed bootstrap code runs in
// the frame. The learner's program reaches the blob worker as message data.
const bootstrap = `<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:; connect-src 'none'">
<script>
addEventListener('message', event => {
  if (event.source !== parent || !event.ports[0]) return;
  const port = event.ports[0];
  const url = URL.createObjectURL(new Blob([event.data.source], {type:'text/javascript'}));
  const worker = new Worker(url);
  let started = false;
  worker.onmessage = ({data}) => {
    if (data?.ready && !started) {
      started = true;
      worker.postMessage(event.data.code);
    } else {
      port.postMessage(data);
      worker.terminate();
    }
  };
  worker.onerror = () => port.postMessage({success:false,output:'',error:'Worker failed'});
}, {once:true});
</script>`;

export function runHosted(source: string, code: string, signal?: AbortSignal): Promise<ExecutionResult> {
  const start = performance.now();
  return new Promise(resolve => {
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.setAttribute('sandbox', 'allow-scripts');
    const channel = new MessageChannel();
    const finish = (result: Omit<ExecutionResult, 'executionTime'>) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      channel.port1.close();
      channel.port2.close();
      frame.remove();
      resolve({ ...result, executionTime: performance.now() - start });
    };
    const fail = (error: string) => finish({ success: false, output: '', error });
    const abort = () => fail('Execution cancelled');
    const timer = setTimeout(() => fail('Execution timed out (5 second limit)'), 5000);
    signal?.addEventListener('abort', abort, { once: true });
    channel.port1.onmessage = ({ data }) => {
      if (typeof data?.success !== 'boolean' || typeof data.output !== 'string'
        || data.output.length > 33000 || (data.error !== undefined && typeof data.error !== 'string')
        || ![undefined, 'empty', 'truncated'].includes(data.outputState)) {
        fail('Invalid worker response');
        return;
      }
      finish({ success: data.success, output: data.output, error: data.error?.slice(0, 4096), outputState: data.outputState });
    };
    frame.onload = () => frame.contentWindow?.postMessage({ source, code }, '*', [channel.port2]);
    frame.srcdoc = bootstrap;
    document.body.append(frame);
  });
}
