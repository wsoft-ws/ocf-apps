// k8sデプロイ時はConfigMapからマウントしたファイルでこれを上書きする
// (k8s/base/mcc/configmap.yaml, ocf-release側のpatch-mcc-config.yaml)。
window.__MCC_CONFIG__ = {
  apiBaseUrl: "http://localhost:8081",
};
