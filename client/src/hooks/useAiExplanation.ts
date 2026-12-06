import { useCallback, useState } from 'react';
import { apiClient } from '../services/apiClient';
import type { AiExplanationRequest, AiExplanationResult } from '../types/api';

export function useAiExplanation() {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiExplanationResult | null>(null);

  const requestExplanation = useCallback(async (payload: AiExplanationRequest) => {
    setIsOpen(true);
    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      const data = await apiClient.explainDecision(payload);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate explanation.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  return {
    isOpen,
    isLoading,
    error,
    result,
    requestExplanation,
    close,
  };
}
