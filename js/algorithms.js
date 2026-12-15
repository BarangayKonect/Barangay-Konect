// LINEAR SEARCH
function linearSearch(array, target, key) {
    for (let i = 0; i < array.length; i++) {
        if (String(array[i][key]) === String(target)) {
            return i;
        }
    }

    return -1;
}

// BINARY SEARCH
// The array must already be sorted by the selected key.
function binarySearch(array, target, key) {
    let low = 0;
    let high = array.length - 1;

    while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        const value = String(array[middle][key]);
        const searchValue = String(target);

        if (value === searchValue) {
            return middle;
        }

        if (value < searchValue) {
            low = middle + 1;
        } else {
            high = middle - 1;
        }
    }

    return -1;
}

// MERGE SORT
function mergeSort(array, key) {
    if (array.length <= 1) {
        return array.slice();
    }

    const middle = Math.floor(array.length / 2);

    const left = mergeSort(array.slice(0, middle), key);
    const right = mergeSort(array.slice(middle), key);

    return merge(left, right, key);
}

function merge(left, right, key) {
    const result = [];
    let i = 0;
    let j = 0;

    while (i < left.length && j < right.length) {
        if (String(left[i][key]) <= String(right[j][key])) {
            result.push(left[i]);
            i++;
        } else {
            result.push(right[j]);
            j++;
        }
    }

    return result.concat(left.slice(i), right.slice(j));
}

// UPPER BOUND (binary search variant)
// Returns the index of the first item whose key is greater than the target.
// The array must already be sorted by the selected key.
function upperBound(array, target, key) {
    let low = 0;
    let high = array.length;
    const searchValue = String(target);

    while (low < high) {
        const middle = Math.floor((low + high) / 2);

        if (String(array[middle][key]) <= searchValue) {
            low = middle + 1;
        } else {
            high = middle;
        }
    }

    return low;
}