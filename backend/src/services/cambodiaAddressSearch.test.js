import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBingAddressResults, searchCambodiaAddress } from './cambodiaAddressSearch.js';

const resultHtml = `
<ol>
  <li class="b_algo">
    <h2><a href="https://example.gov.kh/commune">Updated Commune</a></h2>
    <p>Current commune information &amp; village listing.</p>
  </li>
</ol>`;

test('parses web search result titles, snippets, and safe source links', () => {
  assert.deepEqual(parseBingAddressResults(resultHtml), [{
    title: 'Updated Commune',
    snippet: 'Current commune information & village listing.',
    url: 'https://example.gov.kh/commune',
  }]);
  assert.deepEqual(parseBingAddressResults(
    '<li class="b_algo"><h2><a href="javascript:alert(1)">Unsafe</a></h2><p>Ignore</p></li>',
  ), []);
});

test('searches by village first, then falls back to the commune when no village results exist', async () => {
  const requestedUrls = [];
  const result = await searchCambodiaAddress({
    village: 'Old Village',
    commune: 'Current Commune',
    district: 'District',
    province: 'Province',
  }, {
    fetchImpl: async (url) => {
      requestedUrls.push(new URL(url).searchParams.get('q'));
      return {
        ok: true,
        text: async () => requestedUrls.length === 1 ? '<html></html>' : resultHtml,
      };
    },
  });

  assert.match(requestedUrls[0], /^"Old Village" Current Commune District Province/);
  assert.match(requestedUrls[1], /^"Current Commune" District Province/);
  assert.equal(result.searchedBy, 'commune');
  assert.equal(result.results[0].title, 'Updated Commune');
});

test('does not treat unrelated search results as address evidence', async () => {
  const result = await searchCambodiaAddress({ village: 'Tonle Bassac', commune: 'Tonle Bassac' }, {
    fetchImpl: async () => ({
      ok: true,
      text: async () => `
        <li class="b_algo">
          <h2><a href="https://example.com/unrelated">Unrelated result</a></h2>
          <p>Unrelated text</p>
        </li>`,
    }),
  });

  assert.equal(result.searchedBy, 'commune');
  assert.deepEqual(result.results, []);
});
