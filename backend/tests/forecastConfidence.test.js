const { confidenceFromModelAge, confidenceFromSampleCount } = require('../src/services/forecastService');

describe('forecastService confidence scoring', () => {
  test('a forecast generated less than a day ago is high confidence', () => {
    const generatedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    expect(confidenceFromModelAge(generatedAt).confidence).toBe('high');
  });

  test('a forecast generated 3 days ago is medium confidence', () => {
    const generatedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    expect(confidenceFromModelAge(generatedAt).confidence).toBe('medium');
  });

  test('a forecast generated 2 weeks ago is low confidence', () => {
    const generatedAt = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    expect(confidenceFromModelAge(generatedAt).confidence).toBe('low');
  });

  test('a missing generatedAt timestamp is treated as low confidence', () => {
    expect(confidenceFromModelAge(null).confidence).toBe('low');
  });

  test('confidenceScore is always between 0 and 100', () => {
    const cases = [null, new Date().toISOString(), new Date(Date.now() - 1000 * 60 * 60 * 24 * 30).toISOString()];
    cases.forEach((c) => {
      const { confidenceScore } = confidenceFromModelAge(c);
      expect(confidenceScore).toBeGreaterThanOrEqual(0);
      expect(confidenceScore).toBeLessThanOrEqual(100);
    });
  });

  test('a heuristic average backed by 30+ samples is medium confidence, never high', () => {
    expect(confidenceFromSampleCount(45).confidence).toBe('medium');
  });

  test('a heuristic average backed by a handful of samples is low confidence', () => {
    expect(confidenceFromSampleCount(3).confidence).toBe('low');
  });

  test('zero samples is the lowest confidence score on the sample-count scale', () => {
    const zero = confidenceFromSampleCount(0);
    const some = confidenceFromSampleCount(5);
    expect(zero.confidenceScore).toBeLessThan(some.confidenceScore);
  });
});
