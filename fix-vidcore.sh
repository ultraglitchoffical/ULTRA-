sed -i 's/getMovieUrl(tmdbId: number): string {/getMovieUrl(req: PlaybackRequest): string {\n    const tmdbId = req.tmdbId;/g' server/services/playbackService.ts
sed -i 's/getEpisodeUrl(tmdbId: number, season: number, episode: number): string {/getEpisodeUrl(req: PlaybackRequest): string {\n    const { tmdbId, seasonNumber: season, episodeNumber: episode } = req;/g' server/services/playbackService.ts
sed -i 's/return this.getMovieUrl(content.tmdbId);/return this.getMovieUrl(content);/g' server/services/playbackService.ts
sed -i 's/return this.getEpisodeUrl(content.tmdbId, content.seasonNumber!, content.episodeNumber!);/return this.getEpisodeUrl(content);/g' server/services/playbackService.ts
