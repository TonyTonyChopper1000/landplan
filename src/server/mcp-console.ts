// Imported first by the stdio server: stdout carries JSON-RPC only, so any console.log goes to stderr.
console.log = console.error;
console.info = console.error;
console.debug = console.error;
