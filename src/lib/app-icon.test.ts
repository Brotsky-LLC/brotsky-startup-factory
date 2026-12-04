import { test } from 'node:test'
import assert from 'node:assert/strict'
import { iconCandidates, isPublicHttpUrl } from './app-icon'

test('prefers apple-touch-icon, then the largest icon, then conventional paths', () => {
  const html = `<html><head>
    <link rel="icon" href="/favicon-32.png" sizes="32x32">
    <link rel="icon" href="/favicon-192.png" sizes="192x192">
    <link rel='apple-touch-icon' href='/apple-icon.png?abc=1&amp;d=2'>
  </head></html>`
  assert.deepEqual(iconCandidates(html, 'https://www.prlane.com/'), [
    'https://www.prlane.com/apple-icon.png?abc=1&d=2',
    'https://www.prlane.com/favicon-192.png',
    'https://www.prlane.com/favicon-32.png',
    'https://www.prlane.com/apple-touch-icon.png',
    'https://www.prlane.com/favicon.ico',
  ])
})

test('treats SVG icons as largest and resolves against <base>', () => {
  const html = `<base href="https://cdn.example.com/app/"><link rel="shortcut icon" href="fav.ico"><link rel="icon" type="image/svg+xml" href="icon.svg">`
  assert.deepEqual(iconCandidates(html, 'https://example.com').slice(0, 2), ['https://cdn.example.com/app/icon.svg', 'https://cdn.example.com/app/fav.ico'])
})

test('falls back to conventional paths when the page declares nothing', () => {
  assert.deepEqual(iconCandidates('<html></html>', 'https://mentionmoth.com'), ['https://mentionmoth.com/apple-touch-icon.png', 'https://mentionmoth.com/favicon.ico'])
})

test('blocks private and non-http hosts', () => {
  assert.equal(isPublicHttpUrl('https://mentionmoth.com'), true)
  for (const bad of ['http://localhost:3000', 'http://127.0.0.1', 'http://169.254.169.254/latest', 'http://10.0.0.4', 'http://192.168.1.1', 'http://[::1]/', 'file:///etc/passwd', 'not a url']) assert.equal(isPublicHttpUrl(bad), false, bad)
})

test('an apple-touch-icon still beats an SVG favicon', () => {
  const html = `<link rel="icon" href="/icon.svg?x" sizes="any" type="image/svg+xml"/><link rel="apple-touch-icon" href="/apple-icon?y" type="image/png" sizes="180x180"/>`
  assert.equal(iconCandidates(html, 'https://factory.brotskydesigns.com')[0], 'https://factory.brotskydesigns.com/apple-icon?y')
})
