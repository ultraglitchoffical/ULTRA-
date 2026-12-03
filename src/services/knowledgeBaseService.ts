// Client-side Knowledge Base Service for Support Procedure Articles

export interface KbArticleItem {
  id: string;
  title: string;
  category: 'PLAYBACK' | 'LEGAL' | 'ACCOUNTS' | 'BILLING' | 'TAKEDOWNS' | 'SECURITY' | 'GENERAL';
  content: string;
  summary: string;
  tags: string[];
  isAiEnabled: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const knowledgeBaseService = {
  async fetchArticles(category?: string, search?: string): Promise<KbArticleItem[]> {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (search) params.append('search', search);

    const res = await fetch(`/api/support/kb?${params.toString()}`);
    const json = await res.json();
    if (!json.success) throw new Error(json.error?.message || 'Failed to fetch knowledge base articles');
    return json.data as KbArticleItem[];
  },

  async createArticle(article: Omit<KbArticleItem, 'id' | 'createdAt' | 'updatedAt'>): Promise<KbArticleItem> {
    const res = await fetch('/api/support/kb', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(article)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error?.message || 'Failed to create article');
    return json.data as KbArticleItem;
  },

  async updateArticle(id: string, updates: Partial<KbArticleItem>): Promise<KbArticleItem> {
    const res = await fetch(`/api/support/kb/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates)
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error?.message || 'Failed to update article');
    return json.data as KbArticleItem;
  },

  async deleteArticle(id: string): Promise<boolean> {
    const res = await fetch(`/api/support/kb/${id}`, {
      method: 'DELETE'
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error?.message || 'Failed to delete article');
    return true;
  }
};
