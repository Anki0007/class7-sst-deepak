/**
 * CHAPTER / SYLLABUS ENTRIES DATA
 * -------------------------------------------------------------------------
 * Ordered Newest -> Oldest.
 * You can add a new Started or Finished chapter entry anywhere (top, middle, or bottom) —
 * index.html, sst.html, and science.html sort and merge Started/Finished pairs automatically by date.
 *
 * Optional: add tags: ['Chemistry'] to one row; omit tags or use [] for no tag.
 * shortSub examples: 'Eng', 'Sci', 'Math', 'SST'
 */

const syllabusData = [
	{ date: '02 December 2027', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 5: Connecting the Dots…', page: '97', status: 'Started' },
	{ date: '30 December 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 5: India, a Home to Many', tags: ['History', 'Culture & Heritage'], page: '125', status: 'Started' },     
    { date: '30 December 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 2: India and Her Neighbours', page: '97', status: 'Finished' },    
    { date: '29 December 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 4: Another Peek Beyond the Point', page: '67', status: 'Finished' },
    { date: '09 December 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 2: India and Her Neighbours', tags: ['Geography'], page: '29', status: 'Started' },
    { date: '09 December 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 4: Turning Tides: 11th and 12th Centuries', tags: ['History'], page: '97', status: 'Finished' },
    { date: '07 December 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 4: Another Peek Beyond the Point', page: '67', status: 'Started' },
    { date: '03 December 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 3: Finding Common Ground', page: '47', status: 'Finished' },
    { date: '28 November 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 4: Turning Tides: 11th and 12th Centuries', tags: ['History'], page: '97', status: 'Started' },
    { date: '28 November 2026', shortSub: 'Sci', subject: 'Science', chapter: 'Ch 4: The World of Metals and Non-metals', page: '41', status: 'Finished' },
    { date: '21 November 2026', shortSub: 'Sci', subject: 'Science', chapter: 'Ch 4: The World of Metals and Non-metals', tags: ['Chemistry'], page: '41', status: 'Started' },
    { date: '21 November 2026', shortSub: 'Sci', subject: 'Science', chapter: 'Ch 9: Life Processes in Animals', page: '121', status: 'Finished' },
    { date: '13 November 2026', shortSub: 'Sci', subject: 'Science', chapter: 'Ch 9: Life Processes in Animals', tags: ['Biology'], page: '121', status: 'Started' },
    { date: '13 November 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 6: The State, the Government, and You', page: '143', status: 'Finished' },
    { date: '05 November 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 3: Finding Common Ground', page: '47', status: 'Started' },
    { date: '03 November 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 2: Operations with Integers', page: '24', status: 'Finished' },
    { date: '02 November 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 6: The State, the Government, and You', tags: ['Civics'], page: '143', status: 'Started' },
    { date: '02 November 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 12: My Computer Needs a Break', page: '112', status: 'Finished' },
    { date: '02 November 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 12: My Computer Needs a Break', page: '112', status: 'Started' },
    { date: '30 October 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 3: Empires and Kingdoms: 6th to 10th Centuries', page: '61', status: 'Finished' },
    { date: '14 October 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 2: Operations with Integers', page: '24', status: 'Started' },
    { date: '12 October 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 3: Empires and Kingdoms: 6th to 10th Centuries', tags: ['History'], page: '61', status: 'Started' },
    { date: '12 October 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 1: The Story of Indian Farming', page: '1', status: 'Finished' },
    { date: '12 October 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 1: Geometric Twins', page: '1', status: 'Finished' },
    { date: '30 September 2026', shortSub: 'SST', subject: 'SST Part ⓶', chapter: 'Ch 1: The Story of Indian Farming', tags: ['Geography'], page: '1', status: 'Started' },
    { date: '30 September 2026', shortSub: 'Math', subject: 'Maths Part ⓶', chapter: 'Ch 1: Geometric Twins', page: '1', status: 'Started' },
    { date: '29 September 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 11: Lazy Mama', page: '99', status: 'Finished' },
    { date: '29 September 2026', shortSub: 'Sci', subject: 'Science', chapter: 'Ch 8: Measurement of Time & Motion', page: '105', status: 'Finished' },
    { date: '28 September 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 11: Lazy Mama', page: '99', status: 'Started' },
    { date: '25 September 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 10: Treehuggers', page: '90', status: 'Finished' },
    { date: '23 September 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 10: Treehuggers', page: '90', status: 'Started' },
    { date: '22 September 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 9: The Living Palette', page: '80', status: 'Finished' },
    { date: '21 September 2026', shortSub: 'Sci', subject: 'Science', chapter: 'Ch 8: Measurement of Time & Motion', tags: ['Physics'], page: '105', status: 'Started' },
    { date: '21 September 2026', shortSub: 'Eng', subject: 'English', chapter: 'Ch 9: The Living Palette', page: '80', status: 'Started' }
];
