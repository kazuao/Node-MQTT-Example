// 最小限の MQTT クライアント（EMQX/Mosquitto 向け）
require("dotenv").config();
const os = require("os");
const mqtt = require("mqtt");

// CLI 引数から --interval/-i を取得する簡易パーサ
const argv = process.argv.slice(2);
const getArg = (keys) => {
  const idx = argv.findIndex((k) => keys.includes(k));
  return idx >= 0 ? argv[idx + 1] : undefined;
};

// 文字列の間隔指定（ms/s/m）をミリ秒に変換
const parseIntervalMs = (val, fallbackMs) => {
  if (!val) return fallbackMs;
  if (/^\d+$/.test(val)) return Number(val);
  const m = /^(\d+)(ms|s|m)$/i.exec(val.trim());
  if (!m) return fallbackMs;
  const num = Number(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === "ms") return num;
  if (unit === "s") return num * 1000;
  if (unit === "m") return num * 60 * 1000;
  return fallbackMs;
};

// 接続設定を .env から読む（BROKER_HOST は必須）
const findLocalIp = () => {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        return net.address;
      }
    }
  }
  return undefined;
};

const envHost = process.env.BROKER_HOST && process.env.BROKER_HOST.trim();
const host = envHost || findLocalIp();
console.log("host", host);
const port = Number(process.env.BROKER_PORT || 1883);
const intervalArg = getArg(["--interval", "-i"]);
const intervalMs = parseIntervalMs(process.env.PUBLISH_INTERVAL || intervalArg, 5000);

if (!host) {
  console.error("BROKER_HOST is required but could not be determined from local interfaces");
  process.exit(1);
}

if (!envHost && host) {
  console.log(`[env] BROKER_HOST not set. Using local IP ${host}`);
}

const clientId = `node-client-${Math.random().toString(16).slice(2, 8)}`;
const connectUrl = `mqtt://${host}:${port}`;

console.log(`[mqtt] connecting to ${connectUrl} (clientId=${clientId})`);
// MQTT クライアントを生成（2s 間隔で自動再接続）
const client = mqtt.connect(connectUrl, { clientId, reconnectPeriod: 2000 });

client.on("connect", () => {
  console.log("[mqtt] connected");
  // iPad -> Node の受信用に demo/echo を購読
  client.subscribe("demo/echo", (err) => {
    if (err) {
      console.error("[mqtt] subscribe error demo/echo", err);
      return;
    }
    console.log("[mqtt] subscribed demo/echo");
  });
});

client.on("reconnect", () => console.log("[mqtt] reconnecting..."));
client.on("close", () => console.log("[mqtt] connection closed"));
client.on("error", (err) => console.error("[mqtt] error", err.message));

client.on("message", (topic, payload) => {
  console.log(`[mqtt] message ${topic} ${payload.toString()}`);
});

// Node -> iPad 方向に demo/push へ定期送信
const publishTick = () => {
  const payload = JSON.stringify({
    msg: "hello from node",
    ts: new Date().toISOString(),
  });
  client.publish("demo/push", payload, { qos: 0 }, (err) => {
    if (err) {
      console.error("[mqtt] publish error", err);
      return;
    }
    console.log("[mqtt] publish demo/push", payload);
  });
};

const timer = setInterval(publishTick, intervalMs);

// Ctrl+C / SIGTERM でクリーンに終了
const shutdown = () => {
  clearInterval(timer);
  client.end(() => {
    console.log("[mqtt] client closed");
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
