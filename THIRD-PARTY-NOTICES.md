# 第三方程式與研究來源

## 打包內容

`speed30-helper/assets/vendor/pdf.min.js` 與 `pdf.worker.min.js` 取自 [pdfjs-dist 6.5.438](https://www.npmjs.com/package/pdfjs-dist) 在桃園參考專案的隨附產物，原作者 Mozilla Foundation，授權 Apache License 2.0；完整授權文字隨包放在 `assets/vendor/pdfjs-LICENSE.txt`。本專案自行撰寫其餘應用程式邏輯，未複製參考專案的業務程式碼。

開發測試依賴 Playwright 1.66.1，授權 Apache License 2.0；位於 `node_modules/`，**不包含於擴充功能 ZIP**。

## 僅供研究，未打包

- [imshikar/tn-school-gongwen-autofill](https://github.com/imshikar/tn-school-gongwen-autofill)，MIT，研究快照 `addca5c40b4cb8a879f4b96926a6cbafc964ffd1`。
- [mickey811teaching/tainan-gongwen](https://github.com/mickey811teaching/tainan-gongwen)，MIT，研究快照 `8240433708803171d46f44bf8993f2910c32fd48`。
- [waibaba-fifi/ntpc-gongwen-autofill](https://github.com/waibaba-fifi/ntpc-gongwen-autofill)，MIT，研究快照 `7daf3aba20e2dce22a6701ef3048aeb93d3e853d`。
- [cagoooo/tw-school-gongwen-autofill](https://github.com/cagoooo/tw-school-gongwen-autofill)，MIT，研究快照 `37e1889c4f73cdbe549327c850405310680cbe7d`。
- [jung915st/tw-school-gongwen-autofill taichung](https://github.com/jung915st/tw-school-gongwen-autofill/tree/taichung)，MIT，研究快照 `83f236af2722ecaf25b3c6ea0a5e5ea1323e41ca`。

上述參考專案的 MIT 授權保留在各自 `references/` 研究目錄；本次發佈 ZIP 不含這些目錄。原 v0.4 為使用者提供之原始版本備份，不併入 v1.0 ZIP。
