'use strict';
importScripts('api.js');

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'bloquear', title: 'Bloquear esta web en el PC de tus hijos', contexts: ['page', 'link'] });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  let ok = true;
  try {
    await llamar({ dominio: new URL(info.linkUrl || info.pageUrl).hostname, tipo: 'bloquear' });
  } catch {
    ok = false;
  }
  chrome.action.setBadgeText({ text: ok ? '✓' : '!' });
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 3000);
});
